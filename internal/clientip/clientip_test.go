package clientip

import (
	"net/http"
	"testing"
)

func TestFrom(t *testing.T) {
	trusted, err := ParseTrusted("192.0.2.0/24, 2001:db8::5,")
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct{ peer, header, want string }{
		{"127.0.0.1:1", "203.0.113.9", "203.0.113.9"},
		{"192.0.2.44:1", "spoof, 203.0.113.9", "203.0.113.9"},
		{"[2001:db8::5]:1", "2001:db8:aa::1", "2001:db8:aa::1"},
		{"198.51.100.7:1", "203.0.113.9", "198.51.100.7"},
		{"127.0.0.1:1", "not-an-ip", "127.0.0.1"},
		{"127.0.0.1:1", "", "127.0.0.1"},
		{"no-port", "203.0.113.9", "no-port"},
	} {
		r, _ := http.NewRequest(http.MethodGet, "/", nil)
		r.RemoteAddr = c.peer
		if c.header != "" {
			r.Header.Set("X-Real-IP", c.header)
		}
		if got := From("X-Real-IP", trusted)(r); got != c.want {
			t.Errorf("%s %q: %s, want %s", c.peer, c.header, got, c.want)
		}
		if got := From("", trusted)(r); got != Remote(r) {
			t.Errorf("without a header: %s", got)
		}
	}
	if _, err := ParseTrusted("nope"); err == nil {
		t.Error("a bad proxy was accepted")
	}
}
