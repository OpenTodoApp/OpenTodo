package mail

import (
	"strings"
	"sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ratelimit"
)

// Sending limits (design D7).
const (
	PerRecipientLimit = 5
	ServerLimit       = 100
	LimitWindow       = time.Hour
)

// The request kinds' own limits (OpenSpec change desk-forms, design D8): they
// neither count towards nor wait for the server-wide window, so no desk can
// starve password resets or invitations. The kinds strangers cause through
// public forms (the confirmation and the received message) and those the
// team's work causes (a reply, a resolution) have separate windows, so
// strangers can't silence the team's messages either. Each group has
// RequestServerLimit for the server, well below ServerLimit, and
// RequestOwnerLimit for all of one desk owner's desks.
const (
	RequestServerLimit = 40
	RequestOwnerLimit  = 20
)

// serverKey is the server-wide window's key among the recipients'; visitorKey
// and teamKey are the request kinds' server-wide windows, and the prefixes of
// their per-owner windows.
const (
	serverKey  = "\x00server"
	visitorKey = "\x00requests"
	teamKey    = "\x00requests-team"
)

// Limiter is a sliding window per (kind, recipient) and one for the server,
// plus the request kinds' own windows. Once kept by a ratelimit.Store its
// windows survive a restart (persistent-limits D4).
type Limiter struct {
	mu   sync.Mutex
	now  func() time.Time
	sent *ratelimit.Times
}

// NewLimiter returns an empty limiter.
func NewLimiter(now func() time.Time) *Limiter {
	if now == nil {
		now = time.Now
	}
	return &Limiter{now: now, sent: ratelimit.NewTimes(LimitWindow)}
}

// Keep makes store keep the limiter's windows.
func (l *Limiter) Keep(store *ratelimit.Store) {
	if store != nil {
		l.sent.Attach(store, "mail")
	}
}

// KeepLimits makes store keep the sending limits (persistent-limits).
func (s *Service) KeepLimits(store *ratelimit.Store) {
	if s != nil {
		s.limiter.Keep(store)
	}
}

// paced kinds are sent by a scheduler that spreads them out (the weekly
// digest, stats-and-review D6): they keep the per-recipient limit but neither
// count towards nor wait for the server-wide transactional window, so a
// Friday morning of digests never blocks a password reset.
func paced(kind Kind) bool { return kind == KindDigest }

// IsRequest reports whether kind is one of the request kinds (desk-forms D8).
func IsRequest(kind Kind) bool { return strings.HasPrefix(string(kind), "request_") }

// VisitorCaused reports whether kind is a request kind a form's visitor causes
// (desk-forms D8): the confirmation and the received message.
func VisitorCaused(kind Kind) bool { return kind == KindRequestConfirm || kind == KindRequestReceived }

func recipientKey(kind Kind, recipient string) string {
	return string(kind) + "\x00" + strings.ToLower(strings.TrimSpace(recipient))
}

// window is one sliding window a message counts in.
type window struct {
	key   string
	limit int
}

// windows are the windows of a message of kind to recipient; owner is the
// desk owner whose form or team caused a request kind.
func windows(kind Kind, recipient, owner string) []window {
	w := []window{{recipientKey(kind, recipient), PerRecipientLimit}}
	switch {
	case IsRequest(kind):
		key := teamKey
		if VisitorCaused(kind) {
			key = visitorKey
		}
		w = append(w, window{key, RequestServerLimit}, window{key + "\x00" + owner, RequestOwnerLimit})
	case !paced(kind):
		w = append(w, window{serverKey, ServerLimit})
	}
	return w
}

// fullLocked reports whether any of ws is full at now (l.mu held).
func (l *Limiter) fullLocked(ws []window, now time.Time) bool {
	for _, w := range ws {
		if len(l.sent.Recent(w.key, now)) >= w.limit {
			return true
		}
	}
	return false
}

// Full reports whether a message of kind to recipient would be refused now,
// without reserving anything.
func (l *Limiter) Full(kind Kind, recipient string) bool { return l.full(kind, recipient, "") }

func (l *Limiter) full(kind Kind, recipient, owner string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.fullLocked(windows(kind, recipient, owner), l.now())
}

// Allow reserves one message of kind to recipient, or reports false when one
// of its windows is full.
func (l *Limiter) Allow(kind Kind, recipient string) bool { return l.allow(kind, recipient, "") }

// allow is Allow for a message that owner's desk caused (the request kinds).
func (l *Limiter) allow(kind Kind, recipient, owner string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	ws := windows(kind, recipient, owner)
	if l.fullLocked(ws, now) {
		return false
	}
	for _, w := range ws {
		l.sent.Add(w.key, now)
	}
	return true
}
