package calsync

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// TestRetryAfterPinned pins how a 429's Retry-After becomes the time of the
// next attempt: seconds from now, an HTTP date as given (even a past one),
// else one minute.
func TestRetryAfterPinned(t *testing.T) {
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)
	huge := int64(9223372037)
	cases := []struct {
		header string
		want   time.Time
	}{
		{"", now.Add(time.Minute)},
		{"0", now},
		{"120", now.Add(2 * time.Minute)},
		{" 30 ", now.Add(30 * time.Second)},
		{"-5", now.Add(time.Minute)},
		{"1.5", now.Add(time.Minute)},
		{"soon", now.Add(time.Minute)},
		{"9223372037", now.Add(time.Duration(huge) * time.Second)},
		{"99999999999999999999", now.Add(time.Minute)},
		{"Mon, 30 Nov 2026 12:05:00 GMT", now.Add(5 * time.Minute)},
		{"Monday, 30-Nov-26 12:05:00 GMT", now.Add(5 * time.Minute)},
		{"Mon, 30 Nov 2026 11:00:00 GMT", now.Add(-time.Hour)},
		{"Mon, 30 Nov 2026 12:00:00 GMT", now},
	}
	for _, c := range cases {
		h := http.Header{}
		if c.header != "" {
			h.Set("Retry-After", c.header)
		}
		if got := retryAfter(h, now); !got.Equal(c.want) {
			t.Errorf("Retry-After %q = %v, want %v", c.header, got, c.want)
		}
	}
}

// TestStatusErrorPinned pins the stored reason of a refused DAV answer.
func TestStatusErrorPinned(t *testing.T) {
	cases := []struct {
		status int
		want   Error
	}{
		{401, Error{Reason: ReasonUnauthorized, Status: 401}},
		{403, Error{Reason: ReasonUnauthorized, Status: 403}},
		{404, Error{Reason: "http_404"}},
		{409, Error{Reason: "http_409"}},
		{429, Error{Reason: "http_429"}},
		{500, Error{Reason: "http_500"}},
		{503, Error{Reason: "http_503"}},
	}
	for _, c := range cases {
		e, ok := statusError(c.status).(*Error)
		if !ok || *e != c.want {
			t.Errorf("statusError(%d) = %+v, want %+v", c.status, e, c.want)
		}
	}
}

// TestDAVRateLimitClock: a DAV 429 counts its Retry-After from the
// worker's clock, as Graph and the Google token exchange do.
func TestDAVRateLimitClock(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Retry-After", "90")
		w.WriteHeader(http.StatusTooManyRequests)
	}))
	defer srv.Close()
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)
	d := NewDAV(NewHTTPClient(func(context.Context) bool { return true }), srv.URL, nil, "t", func() time.Time { return now })
	_, err := d.Do(context.Background(), "PROPFIND", srv.URL, nil, nil)
	e, ok := errors.AsType[*Error](err)
	if !ok || e.Reason != ReasonRateLimited || !e.Until.Equal(now.Add(90*time.Second)) {
		t.Fatalf("429 = %v", err)
	}
}
