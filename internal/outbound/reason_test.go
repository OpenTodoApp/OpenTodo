package outbound

import (
	"context"
	"crypto/x509"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"syscall"
	"testing"
	"time"
)

type timeoutErr struct{}

func (timeoutErr) Error() string   { return "i/o timeout" }
func (timeoutErr) Timeout() bool   { return true }
func (timeoutErr) Temporary() bool { return true }

func urlErr(err error) error { return &url.Error{Op: "Get", URL: "https://example.com/", Err: err} }

// TestReason pins the stored reason of a request without an answer, as the
// calendar subscriptions, calendar accounts and issue connections stored it
// before they shared it (the latter two never see the redirect reasons: their
// clients follow no redirects).
func TestReason(t *testing.T) {
	cases := []struct {
		name string
		err  error
		want string
	}{
		{"private target", urlErr(fmt.Errorf("dial: %w", ErrPrivateTarget)), "private_target"},
		{"redirects", urlErr(ErrTooManyRedirects), "too_many_redirects"},
		{"bad redirect url", urlErr(fmt.Errorf("%w: url scheme must be http or https", ErrBadURL)), "invalid_url"},
		{"deadline", urlErr(context.DeadlineExceeded), "timeout"},
		{"bare deadline", context.DeadlineExceeded, "timeout"},
		{"dial timeout", urlErr(&net.OpError{Op: "dial", Err: timeoutErr{}}), "timeout"},
		{"read timeout", &net.OpError{Op: "read", Err: timeoutErr{}}, "timeout"},
		{"dns timeout", urlErr(&net.DNSError{Err: "timeout", Name: "x", IsTimeout: true}), "timeout"},
		{"dns not found", urlErr(fmt.Errorf("resolve x: %w", &net.DNSError{Err: "no such host", Name: "x", IsNotFound: true})), "connection_failed"},
		{"refused", urlErr(&net.OpError{Op: "dial", Err: syscall.ECONNREFUSED}), "connection_failed"},
		{"tls", urlErr(x509.UnknownAuthorityError{}), "connection_failed"},
		{"canceled", urlErr(context.Canceled), "connection_failed"},
		{"other", errors.New("boom"), "connection_failed"},
	}
	for _, c := range cases {
		if got := Reason(c.err); got != c.want {
			t.Errorf("%s: Reason = %q, want %q", c.name, got, c.want)
		}
	}
}

func TestStatusReason(t *testing.T) {
	for status, want := range map[int]string{400: "http_400", 404: "http_404", 429: "http_429", 500: "http_500", 503: "http_503"} {
		if got := StatusReason(status); got != want {
			t.Errorf("StatusReason(%d) = %q, want %q", status, got, want)
		}
	}
}

// TestRetryAfter pins the parse: delay-seconds from the given clock, an HTTP
// date as given (past ones too), nothing else.
func TestRetryAfter(t *testing.T) {
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)
	huge := int64(9223372037) // overflows a Duration, as it always did
	cases := []struct {
		header string
		at     time.Time
		date   bool
		ok     bool
	}{
		{"", time.Time{}, false, false},
		{"0", now, false, true},
		{"120", now.Add(2 * time.Minute), false, true},
		{" 30 ", now.Add(30 * time.Second), false, true},
		{"-5", time.Time{}, false, false},
		{"1.5", time.Time{}, false, false},
		{"soon", time.Time{}, false, false},
		{"9223372037", now.Add(time.Duration(huge) * time.Second), false, true},
		{"99999999999999999999", time.Time{}, false, false},
		{"Mon, 30 Nov 2026 12:05:00 GMT", now.Add(5 * time.Minute), true, true},
		{"Monday, 30-Nov-26 12:05:00 GMT", now.Add(5 * time.Minute), true, true},
		{"Mon Nov 30 12:05:00 2026", now.Add(5 * time.Minute), true, true},
		{"Mon, 30 Nov 2026 11:00:00 GMT", now.Add(-time.Hour), true, true},
		{"2026-11-30T12:05:00Z", time.Time{}, false, false},
	}
	for _, c := range cases {
		h := http.Header{}
		if c.header != "" {
			h.Set("Retry-After", c.header)
		}
		at, date, ok := RetryAfter(h, now)
		if !at.Equal(c.at) || date != c.date || ok != c.ok {
			t.Errorf("Retry-After %q = %v %v %v, want %v %v %v", c.header, at, date, ok, c.at, c.date, c.ok)
		}
	}
}
