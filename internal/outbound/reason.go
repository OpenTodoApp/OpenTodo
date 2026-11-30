package outbound

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

// The stored reasons of a request that got no answer, shared by calendar
// subscriptions, calendar accounts and issue connections.
const (
	ReasonPrivateTarget    = "private_target"
	ReasonTooManyRedirects = "too_many_redirects"
	ReasonInvalidURL       = "invalid_url"
	ReasonTimeout          = "timeout"
	ReasonConnection       = "connection_failed"
)

// Reason maps the error of a request or of reading its body to a stored
// reason. DNS, TLS and refused connections are all ReasonConnection; the
// redirect reasons only come from a client built with FollowRedirects.
func Reason(err error) string {
	var ue *url.Error
	switch {
	case errors.Is(err, ErrPrivateTarget):
		return ReasonPrivateTarget
	case errors.Is(err, ErrTooManyRedirects):
		return ReasonTooManyRedirects
	case errors.Is(err, ErrBadURL):
		return ReasonInvalidURL
	case errors.Is(err, context.DeadlineExceeded),
		errors.As(err, &ue) && ue.Timeout(),
		IsTimeout(err):
		return ReasonTimeout
	}
	return ReasonConnection
}

// StatusReason is the stored reason of an answer with an unexpected status.
func StatusReason(status int) string { return fmt.Sprintf("http_%d", status) }

// RetryAfter reads a Retry-After header against now: delay-seconds (0 or
// more) after now, or an HTTP date as given, even one already past (date
// tells the two apart). ok is false when the header is missing or neither.
func RetryAfter(h http.Header, now time.Time) (at time.Time, date, ok bool) {
	ra := strings.TrimSpace(h.Get("Retry-After"))
	if s, err := strconv.Atoi(ra); err == nil && s >= 0 {
		return now.Add(time.Duration(s) * time.Second), false, true
	}
	if t, err := http.ParseTime(ra); err == nil {
		return t, true, true
	}
	return time.Time{}, false, false
}
