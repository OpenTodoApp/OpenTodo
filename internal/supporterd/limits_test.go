package supporterd

import (
	"bufio"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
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

// A /48 is one customer: it gets four times the limit, not 65,536 times.
func TestFloodFromAWideNetwork(t *testing.T) {
	w := newWorld(t)
	passed := 0
	for i := range perIPMinute * 10 {
		if w.get(fmt.Sprintf("2001:db8:1:%x::1", i*256%65536+i/256)) == http.StatusOK {
			passed++
		}
	}
	if passed != perIPMinute*4 {
		t.Error(passed)
	}
}

// Invented codes from many networks do not shut out a real sign-in.
func TestJunkSignInsShutNobodyOut(t *testing.T) {
	w := newWorld(t)
	for n := range 120 {
		w.ip = fmt.Sprintf("198.51.100.%d", n)
		for range failsPerIP {
			c, q := w.begin()
			w.back(c, "code=junk&state="+q.Get("state"))
		}
	}
	w.ip = "192.0.2.1"
	w.signIn()
	if len(w.svc.sessions) != 1 {
		t.Error("starting a sign-in took memory:", len(w.svc.sessions))
	}
}

func TestOneNetworkAtOnce(t *testing.T) {
	w := newWorld(t)
	for range perIPOnce {
		w.svc.arrive("192.0.2.1")
	}
	if c := w.get("192.0.2.1"); c != http.StatusTooManyRequests {
		t.Error(c)
	}
	if c := w.get("192.0.2.2"); c != http.StatusOK {
		t.Error("another network was refused", c)
	}
	w.svc.depart("192.0.2.1")
	if c := w.get("192.0.2.1"); c != http.StatusOK {
		t.Error(c)
	}
	if len(w.svc.inside) != 1 {
		t.Error("networks are not forgotten:", w.svc.inside)
	}
}

// Bodies that never end hold no place, and are cut off after bodyTime.
func TestSlowBodies(t *testing.T) {
	w := newWorld(t)
	srv := httptest.NewServer(w.svc)
	defer srv.Close()
	var conns []net.Conn
	for i := range atOnce + 10 {
		c, err := net.Dial("tcp", srv.Listener.Addr().String())
		if err != nil {
			t.Fatal(err)
		}
		defer c.Close()
		_, _ = fmt.Fprintf(c, "POST /api/link HTTP/1.1\r\nHost: x\r\nX-Test-IP: 198.51.100.%d\r\nContent-Length: 100\r\n\r\n{", i)
		conns = append(conns, c)
	}
	time.Sleep(200 * time.Millisecond)
	if c := w.get("192.0.2.1"); c != http.StatusOK {
		t.Error("unfinished bodies took every place:", c)
	}
	_ = conns[0].SetReadDeadline(time.Now().Add(bodyTime + 5*time.Second))
	line, _ := bufio.NewReader(conns[0]).ReadString('\n')
	if !strings.Contains(line, "400") {
		t.Errorf("an unfinished body was answered %q", line)
	}
}

func TestLimitMemoryIsBounded(t *testing.T) {
	w := newWorld(t)
	l := newLimit(5, time.Hour)
	for i := range maxKeys + 100 {
		if ok := w.svc.allow(l, whole(fmt.Sprint(i))); ok != (i < maxKeys) {
			t.Fatal(i, ok)
		}
	}
	if len(l.uses) != maxKeys || !w.svc.allow(l, whole("0")) {
		t.Error("a caller already known was refused", len(l.uses))
	}
	w.pass(time.Hour)
	if !w.svc.allow(l, whole("new")) || len(l.uses) != 1 {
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
