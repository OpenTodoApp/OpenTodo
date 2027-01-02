package httpapi

import (
	"crypto/rand"
	"errors"
	"slices"
	"strings"
	"sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/mcpoauth"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Pending device sign-ins (OpenSpec change device-sign-in, D2 and D6). A
// device that asked to be signed in waits here, in memory like the challenges
// of the second factor, so polling every few seconds writes nothing to the
// database. A restart forgets them: the device's next poll gets invalid_grant
// and it starts again with a new code.

// The limits of design D6 are declared here and nowhere else.
const (
	// deviceCodeTTL is how long a sign-in may wait for its approval.
	deviceCodeTTL = 10 * time.Minute
	// deviceInterval is the polling interval, and deviceSlowDown what a poll
	// that comes too early adds to it.
	deviceInterval = 5 * time.Second
	deviceSlowDown = 5 * time.Second
	// devicePendingPerAddress and devicePendingTotal bound the waiting requests.
	devicePendingPerAddress = 20
	devicePendingTotal      = 500
	// deviceKeepExpired is how long an entry stays after its lifetime, so a
	// device that polls slowly still collects an approval given in the last
	// seconds, or hears expired_token rather than that its code is unknown.
	deviceKeepExpired = 2 * time.Minute
	// deviceSlowDownMax is the longest interval slow_down lengthens it to.
	deviceSlowDownMax = 60 * time.Second
	// deviceStartsPerMinute, devicePollsPerMinute, deviceWrongPerAccount and
	// deviceWrongPerAddress are the rate limits: starting per address, polling
	// and refreshing per address, wrong user codes per account in 15 minutes
	// and per address in a minute.
	deviceStartsPerMinute = 10
	devicePollsPerMinute  = 120
	// deviceSignOutsPerMinute has a window of its own per address, so displays
	// that poll from the same address cannot keep one from signing out.
	deviceSignOutsPerMinute = 10
	deviceWrongPerAccount   = 10
	deviceWrongWindow       = 15 * time.Minute
	deviceWrongPerAddress   = 20
)

// deviceGrantType is the grant_type of a device's poll (RFC 8628 §3.4).
const deviceGrantType = "urn:ietf:params:oauth:grant-type:device_code"

// deviceCodeAlphabet is the user code's: consonants only, no vowels and no
// digits, so a code spells nothing and 0/O, 1/I/l are never confused
// (RFC 8628 §6.1).
const (
	deviceCodeAlphabet = "BCDFGHJKLMNPQRSTVWXZ"
	deviceCodeLen      = 8
)

var (
	errDeviceFull        = errors.New("too many device sign-ins are waiting on this server")
	errDeviceFullAddress = errors.New("too many device sign-ins are waiting for this address")
)

type devicePhase uint8

const (
	devicePhasePending devicePhase = iota
	devicePhaseApproved
	devicePhaseDenied
	// devicePhaseBusy is an approval whose tokens are being made.
	devicePhaseBusy
)

// pendingDevice is one waiting sign-in.
type pendingDevice struct {
	hash     string // SHA-256 of the device code
	userCode string // normalized, as typed without a hyphen
	address  string // the key the per-address bound counts under
	device   string
	// scope and asked are what the device asked for; asked is the workspaces it
	// named, checked for form only, nil for every workspace.
	scope    string
	asked    []string
	expires  time.Time
	lastPoll time.Time
	interval time.Duration
	phase    devicePhase
	userID   string
	// ended is the account's ending counter when it approved (design D5): the
	// grant is created only while the counter still has this value.
	ended int64
	// granted and workspaces are the person's answer: the access, and the
	// workspaces the device is limited to, nil for every one.
	granted    string
	workspaces []string
	// grantID and answer are the grant the device collected and the answer that
	// carried its tokens, which the next poll replaces while the answer does
	// not count as received (device-lost-answer D1).
	grantID string
	answer  mcpoauth.DeviceAnswer
}

// devicePending is the set of waiting sign-ins, bounded as a whole and per
// address. The zero value is ready to use.
type devicePending struct {
	mu     sync.Mutex
	byHash map[string]*pendingDevice
	byCode map[string]*pendingDevice
	perKey map[string]int
	// collected holds the sign-ins whose device has its tokens, in case the
	// answer got lost. Nobody waits for them, so the bounds leave them out.
	collected map[string]*pendingDevice
}

// normalizeUserCode is a typed user code as stored: upper case, without
// spaces and hyphens.
func normalizeUserCode(code string) string {
	return strings.Map(func(r rune) rune {
		switch {
		case r == ' ' || r == '-' || r == '\t':
			return -1
		case r >= 'a' && r <= 'z':
			return r - 'a' + 'A'
		}
		return r
	}, code)
}

// displayUserCode is a normalized user code as shown: WDJB-MJHT.
func displayUserCode(code string) string {
	if len(code) != deviceCodeLen {
		return code
	}
	return code[:deviceCodeLen/2] + "-" + code[deviceCodeLen/2:]
}

// newUserCode draws a user code of random characters of the alphabet without
// modulo bias.
func newUserCode() (string, error) {
	const limit = 256 - 256%len(deviceCodeAlphabet) // reject bytes past the last whole multiple
	out := make([]byte, 0, deviceCodeLen)
	buf := make([]byte, deviceCodeLen*2)
	for len(out) < deviceCodeLen {
		if _, err := rand.Read(buf); err != nil {
			return "", err
		}
		for _, b := range buf {
			if int(b) < limit && len(out) < deviceCodeLen {
				out = append(out, deviceCodeAlphabet[int(b)%len(deviceCodeAlphabet)])
			}
		}
	}
	return string(out), nil
}

// start adds a waiting sign-in for the device code with the given hash and
// returns its user code. address is the key the per-address bound counts
// under, and asked the workspaces the device named (nil for every one).
// Requests expired for deviceKeepExpired are removed on the way.
func (p *devicePending) start(now time.Time, address, hash, device, scope string, asked []string) (string, error) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.byHash == nil {
		p.byHash, p.byCode, p.perKey = map[string]*pendingDevice{}, map[string]*pendingDevice{}, map[string]int{}
		p.collected = map[string]*pendingDevice{}
	}
	p.sweep(now)
	switch {
	case len(p.byHash) >= devicePendingTotal:
		return "", errDeviceFull
	case p.perKey[address] >= devicePendingPerAddress:
		return "", errDeviceFullAddress
	}
	var code string
	for {
		c, err := newUserCode()
		if err != nil {
			return "", err
		}
		if _, taken := p.byCode[c]; !taken {
			code = c
			break
		}
	}
	d := &pendingDevice{hash: hash, userCode: code, address: address, device: device, scope: scope, asked: asked,
		expires: now.Add(deviceCodeTTL), interval: deviceInterval}
	p.byHash[hash], p.byCode[code] = d, d
	p.perKey[address]++
	return code, nil
}

// sweep removes what expired more than deviceKeepExpired ago (p.mu held).
func (p *devicePending) sweep(now time.Time) {
	for _, held := range []map[string]*pendingDevice{p.byHash, p.collected} {
		for _, d := range held {
			if now.After(d.expires.Add(deviceKeepExpired)) {
				p.remove(d)
			}
		}
	}
}

// remove forgets d, waiting or collected (p.mu held).
func (p *devicePending) remove(d *pendingDevice) {
	delete(p.collected, d.hash)
	if p.byHash[d.hash] != d {
		return
	}
	delete(p.byHash, d.hash)
	delete(p.byCode, d.userCode)
	if p.perKey[d.address]--; p.perKey[d.address] <= 0 {
		delete(p.perKey, d.address)
	}
}

// size is the number of requests held, for tests.
func (p *devicePending) size() int {
	p.mu.Lock()
	defer p.mu.Unlock()
	return len(p.byHash)
}

// find is the waiting, unanswered, unexpired sign-in with the user code as
// typed, or nil. A request already answered or expired is as good as unknown.
func (p *devicePending) find(now time.Time, typed string) *pendingDevice {
	p.mu.Lock()
	defer p.mu.Unlock()
	d := p.byCode[normalizeUserCode(typed)]
	if d == nil || d.phase != devicePhasePending || !now.Before(d.expires) {
		return nil
	}
	cp := *d
	return &cp
}

// approve records userID's approval for the user code: the scope it gives, the
// workspaces it is limited to (nil for every one) and the account's ending
// counter at that moment. hash is the device code of the request the person
// was shown (find), so a code handed to another request in between is not
// approved in its place. It reports false when no unanswered sign-in has that
// code and hash, so two answers to one code cannot both win.
func (p *devicePending) approve(now time.Time, typed, hash, userID, scope string, workspaces []string, ended int64) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	d := p.byCode[normalizeUserCode(typed)]
	if d == nil || d.hash != hash || d.phase != devicePhasePending || !now.Before(d.expires) {
		return false
	}
	d.phase, d.userID, d.ended = devicePhaseApproved, userID, ended
	d.granted, d.workspaces = scope, slices.Clone(workspaces)
	return true
}

// cancel records the person's refusal; false as for approve.
func (p *devicePending) cancel(now time.Time, typed string) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	d := p.byCode[normalizeUserCode(typed)]
	if d == nil || d.phase != devicePhasePending || !now.Before(d.expires) {
		return false
	}
	d.phase = devicePhaseDenied
	return true
}

// pollResult is what a device's poll finds.
type pollResult uint8

const (
	pollPending pollResult = iota
	pollSlowDown
	pollDenied
	pollExpired
	pollUnknown
	pollApproved
)

// held is the request of a device code, waiting or collected (p.mu held).
func (p *devicePending) held(hash string) *pendingDevice {
	if d := p.byHash[hash]; d != nil {
		return d
	}
	return p.collected[hash]
}

// settle puts an approval back after its tokens were made, or could not be, so
// a later poll asks for them again when the answer got lost. A request that
// made a grant leaves the bounds: nobody waits for it.
func (p *devicePending) settle(d pendingDevice) {
	p.mu.Lock()
	defer p.mu.Unlock()
	held := p.held(d.hash)
	if held == nil {
		return
	}
	held.phase, held.grantID, held.answer = devicePhaseApproved, d.grantID, d.answer
	if held.grantID != "" {
		p.remove(held)
		p.collected[held.hash] = held
	}
}

// forget drops a request that gives no more tokens.
func (p *devicePending) forget(hash string) {
	p.mu.Lock()
	defer p.mu.Unlock()
	if d := p.held(hash); d != nil {
		p.remove(d)
	}
}

// poll answers a device's poll of its device code. A denied request is handed
// out once and removed. An approved one is busy until settle or forget, so
// under concurrent polls exactly one caller makes the tokens, and a poll that
// finds it busy answers pollSlowDown. A poll sooner than the interval answers
// pollSlowDown and lengthens the interval; the returned wait is the interval
// the device must now keep.
func (p *devicePending) poll(now time.Time, hash string) (pollResult, pendingDevice, time.Duration) {
	p.mu.Lock()
	defer p.mu.Unlock()
	d := p.held(hash)
	if d == nil {
		return pollUnknown, pendingDevice{}, 0
	}
	switch {
	case !now.Before(d.expires.Add(deviceKeepExpired)):
		// Forgotten: the sweep had not reached it yet.
		p.remove(d)
		return pollUnknown, pendingDevice{}, 0
	case d.phase == devicePhasePending && !now.Before(d.expires):
		p.remove(d)
		return pollExpired, pendingDevice{}, 0
	}
	if !d.lastPoll.IsZero() && now.Sub(d.lastPoll) < d.interval {
		d.interval = min(d.interval+deviceSlowDown, deviceSlowDownMax)
		d.lastPoll = now
		return pollSlowDown, pendingDevice{}, d.interval
	}
	d.lastPoll = now
	switch d.phase {
	case devicePhaseApproved:
		d.phase = devicePhaseBusy
		return pollApproved, *d, d.interval
	case devicePhaseBusy:
		return pollSlowDown, pendingDevice{}, d.interval
	case devicePhaseDenied:
		p.remove(d)
		return pollDenied, pendingDevice{}, d.interval
	}
	return pollPending, pendingDevice{}, d.interval
}

// deviceScopeOrDefault is the scope a device asked for, read when it named none.
func deviceScopeOrDefault(scope string) (string, bool) {
	if scope == "" {
		return mcpoauth.DeviceScopeRead, true
	}
	return scope, mcpoauth.ValidDeviceScope(scope)
}

// deviceAsked is the workspaces a device named, nil when it named none. They
// are checked for form only, never against the database: the device has no
// session, so the answer must not tell which workspaces exist.
func deviceAsked(named *[]string) ([]string, bool) {
	if named == nil {
		return nil, true
	}
	if n := len(*named); n == 0 || n > mcpoauth.MaxDeviceWorkspaces {
		return nil, false
	}
	return *named, !slices.ContainsFunc(*named, func(id string) bool {
		return id == "" || len(id) > opsync.MaxIDLen || !opsync.ValidEntityID(id)
	})
}
