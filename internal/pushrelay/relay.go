package pushrelay

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"slices"
	"sort"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

// Options configure a Relay.
type Options struct {
	Keys *Keyring
	APNs Sender
	Now  func() time.Time
	// ClientIP is the caller's address for the per-address limits; the
	// connection's remote address when nil.
	ClientIP func(*http.Request) string
	// Development also accepts tokens of Apple's development environment. Off,
	// they are refused: a production key cannot push to them.
	Development bool
	// Log receives error classes only, never request data (discarded when nil).
	Log *slog.Logger
}

// Relay is the push relay's HTTP handler and its in-memory state.
type Relay struct {
	keys *Keyring
	apns Sender
	now  func() time.Time
	ip   func(*http.Request) string
	log  *slog.Logger
	// Separate LRUs (design D6): address counters are created for any request,
	// even garbage, so they live apart and can never evict a device's counters,
	// which are only created after a valid signature, and are never evicted:
	// while the device LRU is full, a device without counters is refused.
	// deadLim remembers tokens Apple refused, so that they reach Apple once an
	// hour and hold no device counter.
	addrLim, devLim, deadLim, instLim *limiter
	development                       bool
	apple                             appleHealth
	delivered                         atomic.Bool // Apple took a push since the start
	stats                             *Stats
	mux                               *http.ServeMux
}

// New builds a relay.
func New(o Options) *Relay {
	r := &Relay{keys: o.Keys, apns: o.APNs, now: o.Now, ip: o.ClientIP, log: o.Log, addrLim: newLimiter(LRUKeys), devLim: newKeepLimiter(LRUKeys), deadLim: newLimiter(LRUKeys), instLim: newLimiter(1),
		development: o.Development, stats: &Stats{}}
	if r.now == nil {
		r.now = time.Now
	}
	if r.ip == nil {
		r.ip = RemoteIP
	}
	if r.log == nil {
		r.log = slog.New(slog.NewTextHandler(io.Discard, nil))
	}
	r.mux = http.NewServeMux()
	r.mux.HandleFunc(RouteRegister, r.handleRegister)
	r.mux.HandleFunc(RouteWake, r.handleWake)
	r.mux.HandleFunc(RouteHealth, r.handleHealth)
	return r
}

// RemoteIP is the connection's remote address without its port.
func RemoteIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// Stats are the relay's daily counters.
func (r *Relay) Stats() *Stats { return r.stats }

// ServeHTTP answers the three routes, 404 and 405 for anything else, and
// never logs the request.
func (r *Relay) ServeHTTP(w http.ResponseWriter, req *http.Request) {
	defer func() {
		if v := recover(); v != nil {
			if v == http.ErrAbortHandler {
				panic(v)
			}
			r.log.Error("relay error", "class", "panic")
			writeErr(w, http.StatusInternalServerError, "internal")
		}
	}()
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	if _, pattern := r.mux.Handler(req); pattern == "" {
		if req.URL.Path == "/v1/register" || req.URL.Path == "/v1/wake" || req.URL.Path == "/v1/health" {
			writeErr(w, http.StatusMethodNotAllowed, CodeMethod)
			return
		}
		writeErr(w, http.StatusNotFound, CodeNotFound)
		return
	}
	r.mux.ServeHTTP(w, req)
}

func writeErr(w http.ResponseWriter, status int, code string) {
	writeJSON(w, status, map[string]string{"error": code})
}

func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func (r *Relay) refuse(w http.ResponseWriter, limit string, retryAfter int64) {
	r.stats.Add("limit." + limit)
	w.Header().Set("Retry-After", strconv.FormatInt(max(retryAfter, 1), 10))
	writeErr(w, http.StatusTooManyRequests, CodeLimit)
}

// readStrict decodes exactly one JSON object of at most MaxBody bytes whose
// fields are fields, spelled exactly so and each at most once: encoding/json
// alone ignores case and keeps the last of two.
func readStrict(w http.ResponseWriter, req *http.Request, v any, fields ...string) bool {
	body, err := io.ReadAll(http.MaxBytesReader(w, req.Body, MaxBody))
	if err != nil {
		return false
	}
	dec := json.NewDecoder(bytes.NewReader(body))
	if t, err := dec.Token(); err != nil || t != json.Delim('{') {
		return false
	}
	seen := map[string]bool{}
	for dec.More() {
		t, err := dec.Token()
		name, ok := t.(string)
		if err != nil || !ok || seen[name] || !slices.Contains(fields, name) {
			return false
		}
		seen[name] = true
		var value json.RawMessage
		if dec.Decode(&value) != nil {
			return false
		}
	}
	if _, err := dec.Token(); err != nil { // the closing brace
		return false
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return false
	}
	return json.Unmarshal(body, v) == nil
}

// appleHealth follows whether Apple takes the relay's pushes at all.
type appleHealth struct {
	mu     sync.Mutex
	failed int // pushes in a row that failed for a reason of the relay's or Apple's own
	last   time.Time
}

const (
	unhealthyAfter = 5
	// unhealthyFor: without a new failure, old ones say nothing about now.
	unhealthyFor = 15 * time.Minute
)

// note records one push and reports whether the relay just became unhealthy.
func (h *appleHealth) note(now time.Time, ok bool) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	if ok {
		h.failed = 0
		return false
	}
	if now.Sub(h.last) > unhealthyFor {
		h.failed = 0
	}
	h.failed++
	h.last = now
	return h.failed == unhealthyAfter
}

func (h *appleHealth) ok(now time.Time) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.failed < unhealthyAfter || now.Sub(h.last) > unhealthyFor
}

func (r *Relay) handleHealth(w http.ResponseWriter, _ *http.Request) {
	if !r.apple.ok(r.now()) {
		writeErr(w, http.StatusBadGateway, CodeAPNs)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int{"protocol": Protocol})
}

type registerIn struct {
	Token       *string `json:"token"`
	Environment *string `json:"environment"`
	WakeKey     *string `json:"wakeKey"`
}

func (r *Relay) handleRegister(w http.ResponseWriter, req *http.Request) {
	if _, name, after := r.addrLim.take(r.now(), addressSlots("ra", r.ip(req), registerAddrWindows)...); name != "" {
		r.refuse(w, name, after)
		return
	}
	var in registerIn
	if !readStrict(w, req, &in, "token", "environment", "wakeKey") || in.Token == nil || in.Environment == nil || in.WakeKey == nil {
		r.stats.Add("register.invalid")
		writeErr(w, http.StatusBadRequest, CodeInvalid)
		return
	}
	tok, tokErr := decodeToken(*in.Token)
	env, envOK := ParseEnvironment(*in.Environment)
	key, keyErr := decodeB64(*in.WakeKey)
	if tokErr != nil || !envOK || (env == Development && !r.development) || keyErr != nil || len(key) != WakeKeySize {
		r.stats.Add("register.invalid")
		writeErr(w, http.StatusBadRequest, CodeInvalid)
		return
	}
	d := Device{Token: tok, Env: env, WakeKey: key, IssuedAt: time.Unix(r.now().Unix(), 0)}
	h, err := r.keys.Seal(d)
	if err != nil {
		r.log.Error("relay error", "class", "seal")
		writeErr(w, http.StatusInternalServerError, "internal")
		return
	}
	r.stats.Add("register.ok")
	writeJSON(w, http.StatusOK, map[string]any{"handle": h, "expiresAt": d.ExpiresAt().Unix()})
}

// decodeToken reads a device token: TokenHexMin to TokenHexMax hex digits.
func decodeToken(s string) ([]byte, error) {
	if len(s) < TokenHexMin || len(s) > TokenHexMax || len(s)%2 != 0 {
		return nil, errors.New("token length")
	}
	return hex.DecodeString(strings.ToLower(s))
}

type wakeIn struct {
	Handle *string `json:"handle"`
	Kind   *string `json:"kind"`
	TS     *int64  `json:"ts"`
	Sig    *string `json:"sig"`
}

func (r *Relay) handleWake(w http.ResponseWriter, req *http.Request) {
	now := r.now()
	if _, name, after := r.addrLim.take(now, addressSlots("wa", r.ip(req), wakeAddrWindows)...); name != "" {
		r.refuse(w, name, after)
		return
	}
	var in wakeIn
	if !readStrict(w, req, &in, "handle", "kind", "ts", "sig") || in.Handle == nil || in.Kind == nil || in.TS == nil || in.Sig == nil ||
		!IsKind(*in.Kind) {
		r.stats.Add("wake.invalid")
		writeErr(w, http.StatusBadRequest, CodeInvalid)
		return
	}
	kind := *in.Kind
	// Again: the body may have taken its time, and the limits count now.
	now = r.now()
	// A forged handle, an unknown key, a wrong signature, a stale time, an
	// issue time ahead of the clock and an environment that is off are one
	// answer: the relay is no oracle (design D4).
	d, err := r.keys.Open(*in.Handle)
	if err != nil || !verifyWake(d, kind, *in.TS, *in.Handle, *in.Sig, now) || d.IssuedAt.Sub(now) > SignatureWindow || (d.Env == Development && !r.development) {
		r.stats.Add("wake." + kind + ".signature")
		writeErr(w, http.StatusUnauthorized, CodeSignature)
		return
	}
	if !now.Before(d.ExpiresAt()) {
		r.stats.Add("wake." + kind + ".expired")
		writeErr(w, http.StatusGone, CodeExpired)
		return
	}
	dead := slot{"x" + d.Env.String(), d.Token, deadWindows}
	if r.deadLim.full(now, dead) {
		r.stats.Add("wake." + kind + ".gone")
		writeErr(w, http.StatusGone, CodeGone)
		return
	}
	ws := refreshWindows
	switch kind {
	case KindDue:
		ws = dueWindows
	case KindNotice:
		ws = noticeWindows
	}
	// Keyed by the token, not the handle: the caps follow the phone across
	// registrations by anyone (design D6). Before the instance's limit, which
	// counts only pushes that go to Apple: a capped phone must not use it up.
	dev, name, after := r.devLim.take(now, slot{"d" + kind, d.Token, ws})
	if name != "" {
		r.refuse(w, name, after)
		return
	}
	if _, name, after := r.instLim.take(now, slot{"instance", nil, instanceWindows}); name != "" {
		dev.giveBack()
		r.refuse(w, name, after)
		return
	}
	// Without the caller's cancellation: hanging up must not reset a push that
	// is on its way. Send has its own timeout.
	out, reason := r.apns.Send(context.WithoutCancel(req.Context()), d, kind)
	if out == Dead && reason == reasonTopic && !r.delivered.Load() {
		// Every phone looks like this when the relay's topic is wrong: do not
		// make the servers forget them before the topic has worked once.
		out = Transient
	}
	// A refused token shows that Apple takes the relay's key, and a throttled
	// one says nothing about it.
	if reason != reasonThrottled && r.apple.note(r.now(), out == Delivered || out == Dead) {
		r.log.Error("relay error", "class", "apns refuses or is unreachable")
	}
	switch out {
	case Delivered:
		r.delivered.Store(true)
		r.stats.Add("wake." + kind + ".sent")
		w.WriteHeader(http.StatusAccepted)
	case Dead:
		// Only tokens Apple knows hold device counters, so invented ones cannot
		// fill them.
		dev.giveBack()
		_, _, _ = r.deadLim.take(r.now(), dead)
		r.stats.Add("wake." + kind + ".gone")
		r.stats.Add("apns." + reason)
		writeErr(w, http.StatusGone, CodeGone)
	default:
		// Certainly not delivered: the retry must not find the phone's cap used
		// up. A push Apple may have, or that it refused because the phone gets
		// too many, stays counted.
		if out == Transient && reason != reasonThrottled {
			dev.giveBack()
		}
		r.stats.Add("wake." + kind + ".failed")
		r.stats.Add("apns." + reason)
		writeErr(w, http.StatusBadGateway, CodeAPNs)
	}
}

// Stats counts events by name until Flush.
type Stats struct {
	mu sync.Mutex
	m  map[string]int64
}

// Add counts one event.
func (s *Stats) Add(name string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.m == nil {
		s.m = map[string]int64{}
	}
	s.m[name]++
}

// Flush returns the counters as "name=n" pairs in name order and starts over.
func (s *Stats) Flush() string {
	s.mu.Lock()
	m := s.m
	s.m = nil
	s.mu.Unlock()
	names := make([]string, 0, len(m))
	for k := range m {
		names = append(names, k)
	}
	sort.Strings(names)
	var b strings.Builder
	for i, k := range names {
		if i > 0 {
			b.WriteByte(' ')
		}
		b.WriteString(k + "=" + strconv.FormatInt(m[k], 10))
	}
	return b.String()
}

// NewWakeKey mints a wake key (a server does this at registration).
func NewWakeKey() ([]byte, error) {
	k := make([]byte, WakeKeySize)
	_, err := rand.Read(k)
	return k, err
}
