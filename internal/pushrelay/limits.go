package pushrelay

import (
	"container/list"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"net/netip"
	"sync"
	"time"
)

// Rate limits (design D6): fixed windows aligned to the clock, counted in an
// LRU of at most LRUKeys keys, in memory only. Keys are HMACs under a salt
// that changes every UTC day, so the counters follow a device token or an
// address without holding either, and cannot be linked from one day to the
// next. A restart forgets everything. What a take counted can be given back,
// so a push Apple did not deliver costs a phone nothing.

// window is one counter to take: its key, the window length and the limit.
type window struct {
	key   string
	span  int64 // seconds
	limit int
	name  string // the counter line's name of a refusal
}

type counter struct {
	key   string
	start int64 // the window's start, Unix seconds
	n     int
}

// slot is one subject to count (a device, an address) in its windows.
type slot struct {
	ns      string
	value   []byte
	windows []window
}

type limiter struct {
	mu  sync.Mutex
	max int
	// keep: never evict a counter. While there is no room, a subject without
	// counters is refused (refusedFull) until some are given back or the UTC
	// day ends. Fails closed: a phone then keeps its own schedule (design D10).
	keep bool
	ll   *list.List // front: most recently used
	m    map[string]*list.Element
	last int64 // the latest time seen, Unix seconds
	day  int64
	salt []byte
}

// refusedFull is a keep limiter's refusal when it has no room.
const refusedFull = "device.full"

func newLimiter(max int) *limiter {
	return &limiter{max: max, ll: list.New(), m: map[string]*list.Element{}, day: -1}
}

func newKeepLimiter(max int) *limiter {
	l := newLimiter(max)
	l.keep = true
	return l
}

// maxLate is how far behind the latest time a caller may be and still count
// there.
const maxLate = 60

// clockLocked is now in Unix seconds, never a little behind what another
// caller already used: counting in an earlier window or day would start the
// current one over. A clock that was really set back is followed. The caller
// holds mu.
func (l *limiter) clockLocked(now time.Time) int64 {
	if at := now.Unix(); at >= l.last || l.last-at > maxLate {
		l.last = at
	}
	return l.last
}

// keyLocked is the salted, daily-rotated key of a value in a namespace. The
// caller holds mu.
func (l *limiter) keyLocked(at int64, ns string, value []byte) string {
	if d := at / 86400; d != l.day {
		l.day, l.salt = d, make([]byte, 32)
		_, _ = rand.Read(l.salt)
		// Yesterday's keys can never match again: drop them.
		l.ll.Init()
		clear(l.m)
	}
	m := hmac.New(sha256.New, l.salt)
	m.Write([]byte(ns))
	m.Write([]byte{0})
	m.Write(value)
	return ns + ":" + string(m.Sum(nil)[:16])
}

// taken is what one take counted, so that it can be given back.
type taken struct {
	l  *limiter
	cs []takenCounter
}

type takenCounter struct {
	e     *list.Element
	start int64
}

// take counts one event in every window of every slot when all of them have
// room, and otherwise counts nothing and returns the refused window's name and
// the seconds until it ends.
func (l *limiter) take(now time.Time, slots ...slot) (t taken, refused string, retryAfter int64) {
	l.mu.Lock()
	defer l.mu.Unlock()
	type pick struct {
		key   string
		start int64
	}
	var picks []pick
	missing, at := 0, l.clockLocked(now)
	for _, s := range slots {
		base := l.keyLocked(at, s.ns, s.value)
		for _, w := range s.windows {
			p := pick{key: base + "/" + w.key, start: at - at%w.span}
			if e, ok := l.m[p.key]; !ok {
				missing++
			} else if c := e.Value.(*counter); c.start == p.start && c.n >= w.limit {
				return taken{}, w.name, p.start + w.span - at
			}
			picks = append(picks, p)
		}
	}
	if l.keep && l.ll.Len()+missing > l.max {
		return taken{}, refusedFull, 86400 - at%86400
	}
	t = taken{l: l, cs: make([]takenCounter, 0, len(picks))}
	for _, p := range picks {
		e := l.getLocked(p.key)
		c := e.Value.(*counter)
		if c.start != p.start {
			c.start, c.n = p.start, 0
		}
		c.n++
		t.cs = append(t.cs, takenCounter{e, p.start})
	}
	return t, "", 0
}

// giveBack uncounts the event, and forgets counters that are back at zero. A
// counter that has moved on to a later window is left alone.
func (t taken) giveBack() {
	if t.l == nil {
		return
	}
	t.l.mu.Lock()
	defer t.l.mu.Unlock()
	for _, tc := range t.cs {
		c := tc.e.Value.(*counter)
		if t.l.m[c.key] != tc.e || c.start != tc.start || c.n == 0 {
			continue
		}
		if c.n--; c.n == 0 {
			t.l.ll.Remove(tc.e)
			delete(t.l.m, c.key)
		}
	}
}

// full reports whether a slot has no room left, without counting.
func (l *limiter) full(now time.Time, s slot) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	at := l.clockLocked(now)
	base := l.keyLocked(at, s.ns, s.value)
	for _, w := range s.windows {
		if e, ok := l.m[base+"/"+w.key]; ok {
			if c := e.Value.(*counter); c.start == at-at%w.span && c.n >= w.limit {
				return true
			}
		}
	}
	return false
}

func (l *limiter) getLocked(key string) *list.Element {
	if e, ok := l.m[key]; ok {
		l.ll.MoveToFront(e)
		return e
	}
	e := l.ll.PushFront(&counter{key: key, start: -1})
	l.m[key] = e
	for l.ll.Len() > l.max {
		old := l.ll.Back()
		l.ll.Remove(old)
		delete(l.m, old.Value.(*counter).key)
	}
	return e
}

func (l *limiter) len() int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.ll.Len()
}

// addressSlots counts a source address: IPv4 as it is, IPv6 per /56 and, with
// IPv6SiteFactor times the room, per /48, which is what one customer commonly
// gets.
func addressSlots(ns, addr string, ws []window) []slot {
	a, err := netip.ParseAddr(addr)
	if err != nil {
		return []slot{{ns, []byte("unknown"), ws}}
	}
	a = a.Unmap()
	if a.Is4() {
		return []slot{{ns, a.AsSlice(), ws}}
	}
	site := make([]window, len(ws))
	for i, w := range ws {
		w.limit *= IPv6SiteFactor
		w.name += ".site"
		site[i] = w
	}
	return []slot{{ns, prefix(a, IPv6PrefixBits), ws}, {ns + "s", prefix(a, IPv6SiteBits), site}}
}

func prefix(a netip.Addr, bits int) []byte {
	p, _ := a.Prefix(bits)
	return p.Addr().AsSlice()
}

// The windows of each limit.
var (
	refreshWindows = []window{{key: "h", span: 3600, limit: RefreshPerDeviceHour, name: "device.refresh"}}
	dueWindows     = []window{
		{key: "h", span: 3600, limit: DuePerDeviceHour, name: "device.due.hour"},
		{key: "d", span: 86400, limit: DuePerDeviceDay, name: "device.due.day"},
	}
	noticeWindows = []window{
		{key: "h", span: 3600, limit: NoticePerDeviceHour, name: "device.notice.hour"},
		{key: "d", span: 86400, limit: NoticePerDeviceDay, name: "device.notice.day"},
	}
	wakeAddrWindows = []window{
		{key: "s", span: 1, limit: WakesPerAddressSecond, name: "address.wake.second"},
		{key: "h", span: 3600, limit: WakesPerAddressHour, name: "address.wake"},
	}
	registerAddrWindows = []window{{key: "h", span: 3600, limit: RegistersPerAddrHour, name: "address.register"}}
	instanceWindows     = []window{{key: "s", span: 1, limit: WakesPerSecond, name: "instance"}}
	// deadWindows remember a token Apple refused until the clock hour ends.
	deadWindows = []window{{key: "h", span: 3600, limit: 1, name: "device.dead"}}
)
