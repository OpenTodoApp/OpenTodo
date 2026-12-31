package pushrelay

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// The attacks and failures of the review before the relay's first deployment,
// each through the relay's own routes.

var reviewStart = time.Unix(1_800_000_000, 0)

type scriptSender struct {
	n      atomic.Int64
	answer func(ctx context.Context, d Device) (Outcome, string)
}

func (s *scriptSender) Send(ctx context.Context, d Device, _ string) (Outcome, string) {
	s.n.Add(1)
	if s.answer == nil {
		return Delivered, ""
	}
	return s.answer(ctx, d)
}

type bench struct {
	t      *testing.T
	now    time.Time
	sender *scriptSender
	r      *Relay
}

func newBench(t *testing.T) *bench {
	b := &bench{t: t, now: reviewStart, sender: &scriptSender{}}
	b.r = New(Options{Keys: ring(t, testKey(1)), APNs: b.sender, Now: func() time.Time { return b.now }})
	return b
}

func (b *bench) post(ip, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest("POST", path, strings.NewReader(body))
	req.RemoteAddr = ip + ":1"
	if strings.Contains(ip, ":") {
		req.RemoteAddr = "[" + ip + "]:1"
	}
	w := httptest.NewRecorder()
	b.r.ServeHTTP(w, req)
	return w
}

type phone struct {
	handle string
	key    []byte
}

func (b *bench) phone(ip string, id int) phone {
	b.t.Helper()
	key, _ := NewWakeKey()
	w := b.post(ip, "/v1/register", fmt.Sprintf(`{"token":"%064x","environment":"production","wakeKey":"%s"}`, id, base64.RawURLEncoding.EncodeToString(key)))
	var out struct{ Handle string }
	_ = json.Unmarshal(w.Body.Bytes(), &out)
	if out.Handle == "" {
		b.t.Fatalf("register: %d %s", w.Code, w.Body)
	}
	return phone{out.Handle, key}
}

func (p phone) wake(kind string, ts int64) string {
	return fmt.Sprintf(`{"handle":"%s","kind":"%s","ts":%d,"sig":"%s"}`, p.handle, kind, ts, Sign(p.key, kind, ts, p.handle))
}

func (b *bench) wake(ip string, p phone, kind string) *httptest.ResponseRecorder {
	return b.post(ip, "/v1/wake", p.wake(kind, b.now.Unix()))
}

// A phone over its cap must not use up the instance's limit: one handle could
// otherwise silence everyone.
func TestCappedPhoneLeavesTheInstanceFree(t *testing.T) {
	b := newBench(t)
	noisy, quiet := b.phone("203.0.113.1", 1), b.phone("198.51.100.1", 2)
	for i := range 20 * WakesPerSecond {
		b.wake(fmt.Sprintf("203.0.113.%d", i%200+1), noisy, KindDue)
	}
	if w := b.wake("198.51.100.1", quiet, KindDue); w.Code != 202 {
		t.Fatalf("another phone in the same second: %d", w.Code)
	}
	if n := b.sender.n.Load(); n != DuePerDeviceHour+1 {
		t.Fatalf("%d pushes reached Apple", n)
	}
}

// One address cannot take the instance's whole second either, with as many
// phones as it likes.
func TestOneAddressLeavesTheInstanceFree(t *testing.T) {
	b := newBench(t)
	var phones []phone
	for i := range 2 * WakesPerSecond {
		phones = append(phones, b.phone(fmt.Sprintf("192.0.2.%d", i+1), i+1))
	}
	quiet := b.phone("198.51.100.1", 1000)
	for _, p := range phones {
		b.wake("203.0.113.9", p, KindDue)
	}
	if w := b.wake("198.51.100.1", quiet, KindDue); w.Code != 202 {
		t.Fatalf("another address in the same second: %d", w.Code)
	}
}

// A push the instance's limit refused does not count against the phone.
func TestInstanceRefusalCostsThePhoneNothing(t *testing.T) {
	b := newBench(t)
	var phones []phone
	for i := range WakesPerSecond + 1 {
		phones = append(phones, b.phone(fmt.Sprintf("192.0.2.%d", i+1), i+1))
	}
	for i, p := range phones[:WakesPerSecond] {
		if w := b.wake(fmt.Sprintf("192.0.2.%d", i+1), p, KindDue); w.Code != 202 {
			t.Fatalf("wake %d: %d", i, w.Code)
		}
	}
	last := phones[WakesPerSecond]
	for range DuePerDeviceHour + 1 {
		if w := b.wake("198.51.100.1", last, KindDue); w.Code != 429 {
			t.Fatalf("over the instance's limit: %d", w.Code)
		}
	}
	b.now = b.now.Add(time.Second)
	if w := b.wake("198.51.100.1", last, KindDue); w.Code != 202 {
		t.Fatalf("a second later: %d", w.Code)
	}
}

// While Apple is unreachable, retries do not use up the phone's cap.
func TestFailedPushesAreNotCounted(t *testing.T) {
	b := newBench(t)
	p := b.phone("198.51.100.1", 1)
	b.sender.answer = func(context.Context, Device) (Outcome, string) { return Transient, "unreachable" }
	for range DuePerDeviceDay + 1 {
		if w := b.wake("198.51.100.1", p, KindDue); w.Code != 502 {
			t.Fatalf("while Apple is down: %d", w.Code)
		}
		b.now = b.now.Add(time.Second)
	}
	b.sender.answer = nil
	for i := range DuePerDeviceHour {
		if w := b.wake("198.51.100.1", p, KindDue); w.Code != 202 {
			t.Fatalf("due %d once Apple is back: %d", i+1, w.Code)
		}
	}
	if w := b.wake("198.51.100.1", p, KindDue); w.Code != 429 {
		t.Fatalf("the cap afterwards: %d", w.Code)
	}
}

// Apple's own "too many for this phone" stays counted.
func TestThrottledPushesAreCounted(t *testing.T) {
	b := newBench(t)
	p := b.phone("198.51.100.1", 1)
	b.sender.answer = func(context.Context, Device) (Outcome, string) { return Transient, "TooManyRequests" }
	for range DuePerDeviceHour {
		b.wake("198.51.100.1", p, KindDue)
	}
	if w := b.wake("198.51.100.1", p, KindDue); w.Code != 429 {
		t.Fatalf("after Apple throttled the phone: %d", w.Code)
	}
}

// Tokens Apple does not know hold no room in the device counters, and reach
// Apple once an hour.
func TestInventedTokensDoNotFillTheCounters(t *testing.T) {
	b := newBench(t)
	b.r.devLim.max = 10
	b.sender.answer = func(_ context.Context, d Device) (Outcome, string) {
		if d.Token[0] == 0 && d.Token[31] < 200 {
			return Dead, "BadDeviceToken"
		}
		return Delivered, ""
	}
	var first phone
	for i := range 50 {
		ip := fmt.Sprintf("203.0.113.%d", i+1)
		p := b.phone(ip, i+1)
		if i == 0 {
			first = p
		}
		if w := b.wake(ip, p, KindDue); w.Code != 410 {
			t.Fatalf("invented token %d: %d", i, w.Code)
		}
		b.now = b.now.Add(time.Second)
	}
	real := b.phone("198.51.100.1", 250)
	if w := b.wake("198.51.100.1", real, KindDue); w.Code != 202 {
		t.Fatalf("a real phone after the flood: %d", w.Code)
	}
	before := b.sender.n.Load()
	if w := b.wake("203.0.113.1", first, KindRefresh); w.Code != 410 || b.sender.n.Load() != before {
		t.Fatalf("a refused token again: %d, %d more requests to Apple", w.Code, b.sender.n.Load()-before)
	}
	b.now = b.now.Add(time.Hour)
	b.wake("203.0.113.1", first, KindRefresh)
	if b.sender.n.Load() != before+1 {
		t.Fatal("a refused token is not tried again an hour later")
	}
}

// Hanging up does not reset a push on its way to Apple.
func TestCallerCannotAbortAPush(t *testing.T) {
	started, ended := make(chan struct{}), make(chan error, 1)
	s := &scriptSender{answer: func(ctx context.Context, _ Device) (Outcome, string) {
		close(started)
		select {
		case <-ctx.Done():
			ended <- ctx.Err()
		case <-time.After(300 * time.Millisecond):
			ended <- nil
		}
		return Delivered, ""
	}}
	b := &bench{t: t, now: time.Now(), sender: s}
	b.r = New(Options{Keys: ring(t, testKey(1)), APNs: s})
	p := b.phone("198.51.100.1", 1)
	srv := httptest.NewServer(b.r)
	defer srv.Close()
	ctx, cancel := context.WithCancel(context.Background())
	go func() { <-started; cancel() }()
	req, _ := http.NewRequestWithContext(ctx, "POST", srv.URL+"/v1/wake", strings.NewReader(p.wake(KindDue, time.Now().Unix())))
	if resp, err := http.DefaultClient.Do(req); err == nil {
		resp.Body.Close()
	}
	if err := <-ended; err != nil {
		t.Fatalf("the push ended with %v", err)
	}
}

// One spelling per request: no other case, no field twice, no line breaks in
// base64url.
func TestOneSpellingPerRequest(t *testing.T) {
	b := newBench(t)
	p := b.phone("198.51.100.1", 1)
	ts := b.now.Unix()
	good := p.wake(KindDue, ts)
	for name, body := range map[string]string{
		"other case":  strings.Replace(good, `"handle"`, `"Handle"`, 1),
		"field twice": strings.Replace(good, `{`, `{"kind":"refresh",`, 1),
		"array":       "[" + good + "]",
		"null":        "null",
		"truncated":   good[:len(good)-1],
	} {
		if w := b.post("198.51.100.1", "/v1/wake", body); w.Code != 400 {
			t.Errorf("%s: %d, want 400", name, w.Code)
		}
	}
	// The last character of a 32-byte signature has two unused bits.
	last := good[len(good)-3]
	const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
	stray := good[:len(good)-3] + string(alphabet[strings.IndexByte(alphabet, last)|1]) + good[len(good)-2:]
	if w := b.post("198.51.100.1", "/v1/wake", stray); w.Code != 401 {
		t.Errorf("stray bits in the signature: %d, want 401", w.Code)
	}
	broken := phone{p.handle[:10] + "\n" + p.handle[10:], p.key}
	body, _ := json.Marshal(map[string]any{"handle": broken.handle, "kind": KindDue, "ts": ts, "sig": Sign(p.key, KindDue, ts, broken.handle)})
	b.now = b.now.Add(time.Second)
	if w := b.post("198.51.100.1", "/v1/wake", string(body)); w.Code != 401 {
		t.Errorf("a line break in the handle: %d, want 401", w.Code)
	}
	if w := b.post("198.51.100.1", "/v1/wake", good); w.Code != 202 {
		t.Errorf("the request itself: %d", w.Code)
	}
}

// A handle issued ahead of the clock would outlive its 30 days.
func TestHandleFromTheFuture(t *testing.T) {
	b := newBench(t)
	d := testDevice(t, b.now.Add(24*time.Hour))
	h, _ := b.r.keys.Seal(d)
	if w := b.wake("198.51.100.1", phone{h, d.WakeKey}, KindDue); w.Code != 401 {
		t.Fatalf("%d, want 401", w.Code)
	}
}

func TestOnlyP256Keys(t *testing.T) {
	for curve, ok := range map[elliptic.Curve]bool{elliptic.P256(): true, elliptic.P384(): false} {
		k, _ := ecdsa.GenerateKey(curve, rand.Reader)
		der, _ := x509.MarshalPKCS8PrivateKey(k)
		if _, err := ParseP8(pem.EncodeToMemory(&pem.Block{Type: "PRIVATE KEY", Bytes: der})); (err == nil) != ok {
			t.Errorf("%s: %v", curve.Params().Name, err)
		}
	}
}

func TestSealingKeysFileHoldsOneValue(t *testing.T) {
	row := `[{"id":1,"key":"` + base64.RawURLEncoding.EncodeToString(make([]byte, 32)) + `"}]`
	if _, err := ParseKeyring([]byte(row + "\n")); err != nil {
		t.Fatal(err)
	}
	if _, err := ParseKeyring([]byte(row + row)); err == nil {
		t.Fatal("a second value was ignored")
	}
}

// Health fails while Apple takes nothing, and recovers. Refused tokens, which
// anyone can cause, do not count.
func TestHealthFollowsApple(t *testing.T) {
	b := newBench(t)
	health := func() int {
		w := httptest.NewRecorder()
		b.r.ServeHTTP(w, httptest.NewRequest("GET", "/v1/health", nil))
		return w.Code
	}
	p := b.phone("198.51.100.1", 1)
	b.sender.answer = func(context.Context, Device) (Outcome, string) { return Transient, "TooManyRequests" }
	for i := range 6 {
		b.wake("198.51.100.1", b.phone(fmt.Sprintf("192.0.2.%d", i+1), 50+i), KindDue)
	}
	if c := health(); c != 200 {
		t.Fatalf("after throttled phones: %d", c)
	}
	fail := func(out Outcome, reason string) {
		b.sender.answer = func(context.Context, Device) (Outcome, string) { return out, reason }
		for i := range 5 {
			b.wake("198.51.100.1", b.phone(fmt.Sprintf("192.0.2.%d", i+1), 100+i), KindDue)
			b.now = b.now.Add(time.Second)
		}
	}
	fail(Dead, "BadDeviceToken")
	if c := health(); c != 200 {
		t.Fatalf("after refused tokens: %d", c)
	}
	b.now = b.now.Add(time.Hour)
	fail(Transient, "InvalidProviderToken")
	if c := health(); c != 502 {
		t.Fatalf("while Apple refuses the key: %d", c)
	}
	b.sender.answer = nil
	b.wake("198.51.100.1", p, KindDue)
	if c := health(); c != 200 {
		t.Fatalf("after a delivered push: %d", c)
	}
	fail(Transient, "unreachable")
	b.now = b.now.Add(16 * time.Minute)
	if c := health(); c != 200 {
		t.Fatalf("long after the last failure: %d", c)
	}
	b.wake("198.51.100.1", b.phone("192.0.2.9", 300), KindDue)
	if c := health(); c != 200 {
		t.Fatalf("one failure long after an outage: %d", c)
	}
}

// slowBody runs f once its body is read to the end: time passes while a caller
// sends a body.
type slowBody struct {
	io.Reader
	f func()
}

func (s *slowBody) Read(p []byte) (int, error) {
	n, err := s.Reader.Read(p)
	if err == io.EOF && s.f != nil {
		s.f()
		s.f = nil
	}
	return n, err
}

// A wake whose body arrives late counts when it arrived, not when it began:
// counting it in an earlier second, hour or day would start the limits over.
func TestSlowBodyDoesNotResetTheLimits(t *testing.T) {
	midnight := time.Unix((reviewStart.Unix()/86400+1)*86400, 0)
	b := newBench(t)
	b.now = midnight.Add(-time.Second)
	p := b.phone("198.51.100.1", 1)
	sent := 0
	for i := range 3 * DuePerDeviceHour {
		b.now = midnight.Add(-time.Second) // begins before midnight
		req := httptest.NewRequest("POST", "/v1/wake", &slowBody{strings.NewReader(p.wake(KindDue, midnight.Unix())), func() { b.now = midnight }})
		req.RemoteAddr = fmt.Sprintf("203.0.113.%d:1", i+1)
		w := httptest.NewRecorder()
		b.r.ServeHTTP(w, req)
		if w.Code == 202 {
			sent++
		}
		if w := b.wake("198.51.100.1", p, KindDue); w.Code == 202 {
			sent++
		}
	}
	if sent != DuePerDeviceHour {
		t.Fatalf("%d alerts across midnight, want %d", sent, DuePerDeviceHour)
	}
}

// Notices are counted apart from reminders (OpenSpec change iphone-notices): a
// phone that used up its notices still gets its reminders, and the other way
// round. The time moves a second per wake, so only the device caps count.
func TestNoticesLeaveRemindersTheirRoom(t *testing.T) {
	b := newBench(t)
	p := b.phone("198.51.100.1", 1)
	for i := range NoticePerDeviceHour {
		if w := b.wake("198.51.100.1", p, KindNotice); w.Code != 202 {
			t.Fatalf("notice %d: %d %s", i, w.Code, w.Body)
		}
		b.now = b.now.Add(time.Second)
	}
	if w := b.wake("198.51.100.1", p, KindNotice); w.Code != 429 {
		t.Fatalf("notice over the hour's cap: %d", w.Code)
	}
	for i := range DuePerDeviceHour {
		if w := b.wake("198.51.100.1", p, KindDue); w.Code != 202 {
			t.Fatalf("due %d after the notices: %d", i, w.Code)
		}
		b.now = b.now.Add(time.Second)
	}
	if w := b.wake("198.51.100.1", p, KindDue); w.Code != 429 {
		t.Fatalf("due over its own cap: %d", w.Code)
	}
}
