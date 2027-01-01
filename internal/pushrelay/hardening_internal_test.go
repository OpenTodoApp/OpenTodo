package pushrelay

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"encoding/base64"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// A connection to Apple that went silent costs one push, not every push until
// the kernel gives up on it.
func TestSilentConnectionIsReplaced(t *testing.T) {
	if apnsPingAfter+apnsPingTimeout >= apnsTimeout {
		t.Fatal("a silent connection outlives the push that finds it")
	}
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {}))
	srv.EnableHTTP2 = true
	srv.StartTLS()
	defer srv.Close()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	var silent atomic.Bool
	var conns atomic.Int64
	go func() {
		for {
			c, err := ln.Accept()
			if err != nil {
				return
			}
			first := conns.Add(1) == 1
			up, err := net.Dial("tcp", srv.Listener.Addr().String())
			if err != nil {
				c.Close()
				return
			}
			pipe := func(dst, src net.Conn) {
				defer dst.Close()
				buf := make([]byte, 32<<10)
				for {
					n, err := src.Read(buf)
					if err != nil {
						return
					}
					if first && silent.Load() {
						continue // swallowed: neither side hears of it
					}
					if _, err := dst.Write(buf[:n]); err != nil {
						return
					}
				}
			}
			go pipe(up, c)
			go pipe(c, up)
		}
	}()
	tr := newTransport()
	if tr.HTTP2 == nil || tr.HTTP2.SendPingTimeout != apnsPingAfter || tr.HTTP2.PingTimeout != apnsPingTimeout {
		t.Fatalf("the connection to Apple is not watched: %+v", tr.HTTP2)
	}
	tr.HTTP2.SendPingTimeout, tr.HTTP2.PingTimeout = 300*time.Millisecond, 300*time.Millisecond
	pool := x509.NewCertPool()
	pool.AddCert(srv.Certificate())
	tr.TLSClientConfig.RootCAs, tr.TLSClientConfig.ServerName = pool, "example.com"
	defer tr.CloseIdleConnections()
	key, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	a, err := NewAPNs(APNsConfig{Key: key, KeyID: "K", TeamID: "T", Client: &http.Client{Transport: tr},
		Hosts: map[Environment]string{Production: "https://" + ln.Addr().String()}})
	if err != nil {
		t.Fatal(err)
	}
	d := Device{Token: make([]byte, 32), Env: Production}
	if out, why := a.Send(context.Background(), d, KindDue); out != Delivered {
		t.Fatalf("healthy: %v %s", out, why)
	}
	silent.Store(true)
	a.Send(context.Background(), d, KindDue) // finds the silence
	if out, why := a.Send(context.Background(), d, KindDue); out != Delivered {
		t.Fatalf("after the silence: %v %s", out, why)
	}
}

// Development tokens are refused unless the relay is told otherwise, also in a
// handle issued before.
func TestDevelopmentIsOptIn(t *testing.T) {
	b := newBench(t)
	body := `{"token":"` + strings.Repeat("ab", 32) + `","environment":"development","wakeKey":"` + base64.RawURLEncoding.EncodeToString(make([]byte, 32)) + `"}`
	if w := b.post("198.51.100.1", "/v1/register", body); w.Code != 400 {
		t.Fatalf("register: %d, want 400", w.Code)
	}
	d := testDevice(t, b.now)
	d.Env = Development
	h, _ := b.r.keys.Seal(d)
	if w := b.wake("198.51.100.1", phone{h, d.WakeKey}, KindDue); w.Code != 401 || b.sender.n.Load() != 0 {
		t.Fatalf("wake: %d, want 401", w.Code)
	}
	b.r.development = true
	if w := b.post("198.51.100.1", "/v1/register", body); w.Code != 200 {
		t.Fatalf("register when allowed: %d", w.Code)
	}
}

// A refused development token says nothing about the same production token.
func TestRefusedTokenIsPerEnvironment(t *testing.T) {
	b := newBench(t)
	b.r.development = true
	b.sender.answer = func(_ context.Context, d Device) (Outcome, string) {
		if d.Env == Development {
			return Dead, "BadDeviceToken"
		}
		return Delivered, ""
	}
	d := testDevice(t, b.now)
	for env, want := range map[Environment]int{Development: 410, Production: 202} {
		d.Env = env
		h, _ := b.r.keys.Seal(d)
		for range 2 {
			if w := b.wake("198.51.100.1", phone{h, d.WakeKey}, KindDue); w.Code != want {
				t.Errorf("%s: %d, want %d", env, w.Code, want)
			}
		}
	}
}

// The /56s of one IPv6 /48 share a wider limit.
func TestIPv6SiteLimit(t *testing.T) {
	b := newBench(t)
	ok := 0
	for i := range 256 {
		if w := b.post(fmt.Sprintf("2001:db8:7:%x00::1", i), "/v1/register", "{}"); w.Code == 400 {
			ok++
		}
	}
	if want := RegistersPerAddrHour * IPv6SiteFactor; ok != want {
		t.Fatalf("%d registrations from one /48, want %d", ok, want)
	}
	if w := b.post("2001:db8:8::1", "/v1/register", "{}"); w.Code != 400 {
		t.Fatalf("another /48: %d", w.Code)
	}
}

func TestGiveBack(t *testing.T) {
	l := newKeepLimiter(4)
	a, bb := slot{"d", []byte("a"), dueWindows}, slot{"d", []byte("b"), dueWindows}
	t1, _, _ := l.take(reviewStart, a)
	t2, _, _ := l.take(reviewStart, a)
	t1.giveBack()
	if l.len() != 2 {
		t.Fatalf("%d counters while one event is left", l.len())
	}
	t2.giveBack()
	t2.giveBack() // twice changes nothing
	if l.len() != 0 {
		t.Fatalf("%d counters after both were given back", l.len())
	}
	// An event of an earlier hour leaves the current hour alone.
	old, _, _ := l.take(reviewStart, bb)
	for range DuePerDeviceHour {
		_, _, _ = l.take(reviewStart.Add(time.Hour), bb)
	}
	old.giveBack()
	if _, name, _ := l.take(reviewStart.Add(time.Hour), bb); name != "device.due.hour" {
		t.Fatalf("the current hour's cap after an old event was given back: %q", name)
	}
	taken{}.giveBack()
}

// Concurrent requests can reach the limiter out of order: one that is a little
// late counts in the current window, and a clock really set back is followed.
func TestLimiterDoesNotGoBack(t *testing.T) {
	midnight := time.Unix((reviewStart.Unix()/86400+1)*86400, 0)
	l := newKeepLimiter(100)
	s := slot{"d", []byte("a"), dueWindows}
	for range DuePerDeviceHour {
		if _, name, _ := l.take(midnight, s); name != "" {
			t.Fatal(name)
		}
	}
	if !l.full(midnight.Add(-time.Second), s) {
		t.Fatal("a late look found room")
	}
	if _, name, _ := l.take(midnight.Add(-time.Second), s); name != "device.due.hour" {
		t.Fatalf("a late event: %q", name)
	}
	if _, name, _ := l.take(midnight, s); name != "device.due.hour" {
		t.Fatalf("after a late event: %q", name)
	}
	if _, name, _ := l.take(midnight.Add(-2*time.Hour), s); name != "" {
		t.Fatalf("a clock set back two hours: %q", name)
	}
}

// A due takes two counters: with room for one, nobody loses theirs.
func TestFullKeepLimiter(t *testing.T) {
	l := newKeepLimiter(3)
	if _, name, _ := l.take(reviewStart, slot{"d", []byte("a"), dueWindows}); name != "" {
		t.Fatal(name)
	}
	_, name, after := l.take(reviewStart, slot{"d", []byte("b"), dueWindows})
	if want := 86400 - reviewStart.Unix()%86400; name != refusedFull || after != want || l.len() != 2 {
		t.Fatalf("%q, retry after %d (want %d), %d counters", name, after, want, l.len())
	}
}

// Only a push that certainly did not reach Apple is given back.
func TestUnansweredPushStaysCounted(t *testing.T) {
	received := make(chan struct{}, 1)
	srv := httptest.NewUnstartedServer(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		received <- struct{}{}
		<-r.Context().Done() // took it, never answers
	}))
	srv.EnableHTTP2 = true
	srv.StartTLS()
	defer srv.Close()
	key, _ := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	a, err := NewAPNs(APNsConfig{Key: key, KeyID: "K", TeamID: "T", Client: srv.Client(), Hosts: map[Environment]string{Production: srv.URL}})
	if err != nil {
		t.Fatal(err)
	}
	d := Device{Token: make([]byte, 32), Env: Production}
	ctx, cancel := context.WithCancel(context.Background())
	go func() { <-received; time.Sleep(50 * time.Millisecond); cancel() }()
	if out, why := a.Send(ctx, d, KindDue); out != Unknown {
		t.Fatalf("no answer: %v %s", out, why)
	}
	srv.Close()
	if out, why := a.Send(context.Background(), d, KindDue); out != Transient {
		t.Fatalf("no connection: %v %s", out, why)
	}
	b := newBench(t)
	p := b.phone("198.51.100.1", 1)
	b.sender.answer = func(context.Context, Device) (Outcome, string) { return Unknown, "unanswered" }
	for range DuePerDeviceHour {
		if w := b.wake("198.51.100.1", p, KindDue); w.Code != 502 {
			t.Fatalf("unanswered: %d", w.Code)
		}
	}
	if w := b.wake("198.51.100.1", p, KindDue); w.Code != 429 {
		t.Fatalf("over the cap with pushes Apple may have: %d", w.Code)
	}
}

func FuzzOpen(f *testing.F) {
	k, err := NewKeyring([]SealKey{testKey(1)})
	if err != nil {
		f.Fatal(err)
	}
	h, _ := k.Seal(Device{Token: make([]byte, 32), Env: Production, WakeKey: make([]byte, WakeKeySize), IssuedAt: reviewStart})
	f.Add(h)
	f.Fuzz(func(t *testing.T, s string) {
		if _, err := k.Open(s); err == nil && s != h {
			t.Fatalf("another spelling opens: %q", s)
		}
	})
}
