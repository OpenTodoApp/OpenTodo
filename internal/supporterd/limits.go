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

// allow counts one use of key and reports whether it is within the limit. The
// key is kept as a hash salted for this process, never as written.
func (s *Service) allow(l *limit, key string) bool {
	now := s.o.Now()
	k := sha256.Sum256([]byte(s.salt + key))
	s.mu.Lock() // one count at a time, so that a burst cannot pass together
	defer s.mu.Unlock()
	if !now.Before(l.ends) {
		l.ends, l.uses = now.Add(l.window), map[[sha256.Size]byte]int{}
	}
	n, known := l.uses[k]
	if n >= l.max || !known && len(l.uses) >= maxKeys {
		return false
	}
	l.uses[k] = n + 1
	return true
}

// network is whom a limit counts: an IPv4 address, or the /64 of an IPv6 one,
// because one home or server has all of it.
func (s *Service) network(r *http.Request) string {
	ip := s.o.ClientIP(r)
	a, err := netip.ParseAddr(ip)
	if err != nil {
		return ip
	}
	if a = a.Unmap(); a.Is4() {
		return a.String()
	}
	p, err := a.WithZone("").Prefix(64)
	if err != nil {
		return ip
	}
	return p.String()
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
