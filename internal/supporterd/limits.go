package supporterd

import (
	"crypto/sha256"
	"net/http"
	"net/netip"
	"time"
)

// maxKeys bounds a limit's memory. Past it, callers not seen in this window
// are refused: a flood from more networks than that must not grow the service.
const maxKeys = 50_000

// limit counts uses per key in a window that is the same for every key, so
// that forgetting them all costs nothing however many there are.
type limit struct {
	max    int
	window time.Duration
	ends   time.Time
	uses   map[[sha256.Size]byte]int
}

func newLimit(max int, window time.Duration) *limit { return &limit{max: max, window: window} }

// caller is whom a limit counts, and how many times the limit it may have.
type caller struct {
	key   string
	times int
}

func (c caller) String() string { return c.key }

// whole is a caller with the limit as it is.
func whole(key string) caller { return caller{key, 1} }

// networks is who a request comes from: an IPv4 address, or the /64, the /56
// and the /48 of an IPv6 one, narrowest first. One customer has at least a /64
// and can have a /48, so a wider network gets a few times the limit, not one
// for each of its parts.
func (s *Service) networks(r *http.Request) []caller {
	ip := s.o.ClientIP(r)
	a, err := netip.ParseAddr(ip)
	if err != nil {
		return []caller{whole(ip)}
	}
	if a = a.Unmap().WithZone(""); a.Is4() {
		return []caller{whole(a.String())}
	}
	var out []caller
	for i, bits := range []int{64, 56, 48} {
		out = append(out, caller{netip.PrefixFrom(a, bits).Masked().String(), 1 << i})
	}
	return out
}

func (s *Service) hash(c caller) [sha256.Size]byte { return sha256.Sum256([]byte(s.salt + c.key)) }

// allow counts one use for every caller and reports whether all are within the
// limit; past it, nothing is counted. A caller is kept as a hash salted for this
// process, never as written.
func (s *Service) allow(l *limit, callers ...caller) bool {
	now := s.o.Now()
	s.mu.Lock() // one count at a time, so that a burst cannot pass together
	defer s.mu.Unlock()
	if !now.Before(l.ends) {
		l.ends, l.uses = now.Add(l.window), map[[sha256.Size]byte]int{}
	}
	for _, c := range callers {
		n, known := l.uses[s.hash(c)]
		if n >= l.max*c.times || !known && len(l.uses) >= maxKeys {
			return false
		}
	}
	for _, c := range callers {
		l.uses[s.hash(c)]++
	}
	return true
}

// spent reports whether a caller has reached the limit, counting nothing.
func (s *Service) spent(l *limit, callers ...caller) bool {
	now := s.o.Now()
	s.mu.Lock()
	defer s.mu.Unlock()
	if !now.Before(l.ends) {
		return false
	}
	for _, c := range callers {
		if l.uses[s.hash(c)] >= l.max*c.times {
			return true
		}
	}
	return false
}

// arrive counts a network's request under way and reports whether it may go
// on; depart forgets it when it is over.
func (s *Service) arrive(network string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.inside[network] >= perIPOnce {
		return false
	}
	s.inside[network]++
	return true
}

func (s *Service) depart(network string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.inside[network]--; s.inside[network] <= 0 {
		delete(s.inside, network)
	}
}

// enter takes a place without waiting for one; leave gives it back.
func enter(places chan struct{}) bool {
	select {
	case places <- struct{}{}:
		return true
	default:
		return false
	}
}

func leave(places chan struct{}) { <-places }
