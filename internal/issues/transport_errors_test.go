package issues

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

// TestResetTimePinned pins when a rate-limited connection may poll again: a
// future reset header, else Retry-After seconds or a future HTTP date, else
// one minute.
func TestResetTimePinned(t *testing.T) {
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)
	huge := int64(9223372037)
	cases := []struct {
		name string
		h    map[string]string
		want time.Time
	}{
		{"none", nil, now.Add(time.Minute)},
		{"x reset", map[string]string{"X-RateLimit-Reset": fmt.Sprint(now.Add(time.Hour).Unix())}, now.Add(time.Hour)},
		{"reset", map[string]string{"RateLimit-Reset": fmt.Sprint(now.Add(time.Hour).Unix())}, now.Add(time.Hour)},
		{"x reset first", map[string]string{"X-RateLimit-Reset": fmt.Sprint(now.Add(time.Hour).Unix()), "RateLimit-Reset": fmt.Sprint(now.Add(2 * time.Hour).Unix())}, now.Add(time.Hour)},
		{"past reset", map[string]string{"X-RateLimit-Reset": fmt.Sprint(now.Add(-time.Hour).Unix()), "Retry-After": "30"}, now.Add(30 * time.Second)},
		{"reset now", map[string]string{"X-RateLimit-Reset": fmt.Sprint(now.Unix())}, now.Add(time.Minute)},
		{"zero reset", map[string]string{"X-RateLimit-Reset": "0"}, now.Add(time.Minute)},
		{"seconds", map[string]string{"Retry-After": "120"}, now.Add(2 * time.Minute)},
		{"zero seconds", map[string]string{"Retry-After": "0"}, now},
		{"spaces", map[string]string{"Retry-After": " 30 "}, now.Add(30 * time.Second)},
		{"negative", map[string]string{"Retry-After": "-5"}, now.Add(time.Minute)},
		{"fraction", map[string]string{"Retry-After": "1.5"}, now.Add(time.Minute)},
		{"huge", map[string]string{"Retry-After": "9223372037"}, now.Add(time.Duration(huge) * time.Second)},
		{"out of range", map[string]string{"Retry-After": "99999999999999999999"}, now.Add(time.Minute)},
		{"future date", map[string]string{"Retry-After": "Mon, 30 Nov 2026 12:05:00 GMT"}, now.Add(5 * time.Minute)},
		{"rfc850 date", map[string]string{"Retry-After": "Monday, 30-Nov-26 12:05:00 GMT"}, now.Add(5 * time.Minute)},
		{"past date", map[string]string{"Retry-After": "Mon, 30 Nov 2026 11:00:00 GMT"}, now.Add(time.Minute)},
		{"date now", map[string]string{"Retry-After": "Mon, 30 Nov 2026 12:00:00 GMT"}, now.Add(time.Minute)},
		{"garbage", map[string]string{"Retry-After": "soon"}, now.Add(time.Minute)},
	}
	for _, c := range cases {
		h := http.Header{}
		for k, v := range c.h {
			h.Set(k, v)
		}
		if got := resetTime(h, now); !got.Equal(c.want) {
			t.Errorf("%s: resetTime = %v, want %v", c.name, got, c.want)
		}
	}
}

// TestStatusPinned pins the error of each provider answer status.
func TestStatusPinned(t *testing.T) {
	now := time.Date(2026, 11, 30, 12, 0, 0, 0, time.UTC)
	cases := []struct {
		status int
		h      map[string]string
		reason string // "" for a success, ReasonRateLimited for a RateLimitedError
		until  time.Time
	}{
		{200, nil, "", time.Time{}},
		{204, nil, "", time.Time{}},
		{304, nil, "", time.Time{}},
		{301, map[string]string{"Location": "/elsewhere"}, ReasonRedirect, time.Time{}},
		{307, map[string]string{"Location": "/elsewhere"}, ReasonRedirect, time.Time{}},
		{401, nil, ReasonUnauthorized, time.Time{}},
		{403, nil, ReasonUnauthorized, time.Time{}},
		{403, map[string]string{"Retry-After": "60"}, ReasonRateLimited, now.Add(time.Minute)},
		{403, map[string]string{"X-RateLimit-Remaining": "0"}, ReasonRateLimited, now.Add(time.Minute)},
		{403, map[string]string{"RateLimit-Remaining": "0", "RateLimit-Reset": fmt.Sprint(now.Add(time.Hour).Unix())}, ReasonRateLimited, now.Add(time.Hour)},
		{401, map[string]string{"Retry-After": "60"}, ReasonUnauthorized, time.Time{}},
		{404, nil, ReasonNotFoundRemote, time.Time{}},
		{429, nil, ReasonRateLimited, now.Add(time.Minute)},
		{429, map[string]string{"Retry-After": "5"}, ReasonRateLimited, now.Add(5 * time.Second)},
		{400, nil, "http_400", time.Time{}},
		{422, nil, "http_422", time.Time{}},
		{500, nil, "http_500", time.Time{}},
		{502, nil, "http_502", time.Time{}},
		{503, map[string]string{"Retry-After": "60"}, "http_503", time.Time{}},
	}
	for _, c := range cases {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			for k, v := range c.h {
				w.Header().Set(k, v)
			}
			w.WriteHeader(c.status)
		}))
		a := &api{client: NewHTTPClient(func(context.Context) bool { return true }), base: srv.URL, auth: func(http.Header) {}, version: "t", now: func() time.Time { return now }}
		_, err := a.get(context.Background(), "/x", nil, "")
		srv.Close()
		var rl *RateLimitedError
		var pe *Error
		switch {
		case c.reason == "":
			if err != nil {
				t.Errorf("%d %v: err = %v", c.status, c.h, err)
			}
		case c.reason == ReasonRateLimited:
			if !errors.As(err, &rl) || !rl.Until.Equal(c.until) {
				t.Errorf("%d %v: err = %v, want rate limited until %v", c.status, c.h, err, c.until)
			}
		case !errors.As(err, &pe) || pe.Reason != c.reason:
			t.Errorf("%d %v: err = %v, want %s", c.status, c.h, err, c.reason)
		}
	}
}
