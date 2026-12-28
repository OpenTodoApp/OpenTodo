package supporterd

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func (w *world) get(ip string) int {
	r := httptest.NewRequest(http.MethodGet, "/", nil)
	r.Header.Set("X-Test-IP", ip)
	return w.do(r).code
}

func TestFloodFromOneNetwork(t *testing.T) {
	w := newWorld(t)
	for i := range perIPMinute { // one IPv6 network, a new address each time
		if c := w.get(fmt.Sprintf("2001:db8:1:2::%x", i+1)); c != http.StatusOK {
			t.Fatal(i, c)
		}
	}
	if c := w.get("2001:db8:1:2:ffff::1"); c != http.StatusTooManyRequests {
		t.Error("the same /64 went on", c)
	}
	if c := w.get("2001:db8:1:3::1"); c != http.StatusOK {
		t.Error("another network was refused", c)
	}
	w.pass(time.Minute)
	if c := w.get("2001:db8:1:2::1"); c != http.StatusOK {
		t.Error("still refused a minute later", c)
	}
}

func TestLimitMemoryIsBounded(t *testing.T) {
	w := newWorld(t)
	l := newLimit(5, time.Hour)
	for i := range maxKeys + 100 {
		if ok := w.svc.allow(l, fmt.Sprint(i)); ok != (i < maxKeys) {
			t.Fatal(i, ok)
		}
	}
	if len(l.uses) != maxKeys || !w.svc.allow(l, "0") {
		t.Error("a caller already known was refused", len(l.uses))
	}
	w.pass(time.Hour)
	if !w.svc.allow(l, "new") || len(l.uses) != 1 {
		t.Error("the window did not start again")
	}
}

func TestTooManyAtOnce(t *testing.T) {
	w := newWorld(t)
	for range atOnce {
		enter(w.svc.busy)
	}
	if c := w.get("192.0.2.1"); c != http.StatusServiceUnavailable {
		t.Error(c)
	}
	leave(w.svc.busy)
	if c := w.get("192.0.2.1"); c != http.StatusOK || len(w.svc.busy) != atOnce-1 {
		t.Error("the place was not given back", c)
	}
}

// Nobody uses up what the platforms allow us.
func TestPlatformQuotas(t *testing.T) {
	w := newWorld(t)
	for i := range looksPerPerson + 1 { // a new sign-in each time does not help
		w.ip = fmt.Sprintf("192.0.2.%d", i)
		c := w.signIn()
		a := w.post("/api/check", account(), c)
		if (a.code == http.StatusServiceUnavailable) != (i == looksPerPerson) {
			t.Fatal(i, a.code, a.body)
		}
	}
	if w.asked != looksPerPerson {
		t.Error(w.asked)
	}

	w.pass(time.Hour)
	c := w.signIn()
	for range askingOnce {
		enter(w.svc.asking)
	}
	if a := w.post("/api/check", account(), c); a.code != http.StatusServiceUnavailable || w.asked != looksPerPerson {
		t.Error("GitHub was asked beyond the places", a.code, w.asked)
	}
}

func TestCoffeeIsReadOnceAMinute(t *testing.T) {
	w := newWorld(t)
	reads := 0
	next := w.svc.o.Coffee.client.Transport
	w.svc.o.Coffee.client.Transport = roundTrip(func(r *http.Request) (*http.Response, error) {
		reads++
		return next.RoundTrip(r)
	})
	for i := range 5 {
		w.ask(fmt.Sprintf("a%d@example.com", i))
		w.svc.Work(t.Context())
	}
	if reads != 2 { // coffees, then memberships
		t.Error(reads, "requests for five addresses in one moment")
	}
	w.pass(readEvery)
	w.svc.Work(t.Context())
	if reads != 4 {
		t.Error(reads)
	}
}

type roundTrip func(*http.Request) (*http.Response, error)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
