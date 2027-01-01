package httpapi

import (
	"fmt"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

// Pending device sign-ins (device-sign-in D2, D6) on a clock the test moves.

var devClock = time.UnixMilli(1_800_000_000_000)

func startDevice(t *testing.T, p *devicePending, now time.Time, address, hash string) string {
	t.Helper()
	code, err := p.start(now, address, hash, "Kitchen", "read", nil)
	if err != nil {
		t.Fatalf("start: %v", err)
	}
	return code
}

// A user code has 8 characters of the alphabet, shown as two groups of four,
// and case, spaces and hyphens do not matter when it is typed.
func TestDeviceUserCodeShape(t *testing.T) {
	var p devicePending
	code := startDevice(t, &p, devClock, "a", "h1")
	if len(code) != deviceCodeLen || strings.Trim(code, deviceCodeAlphabet) != "" {
		t.Fatalf("code = %q", code)
	}
	shown := displayUserCode(code)
	if len(shown) != 9 || shown[4] != '-' {
		t.Fatalf("shown = %q", shown)
	}
	for _, typed := range []string{code, shown, strings.ToLower(shown), strings.ToLower(code[:4]) + " " + code[4:], " " + code + " "} {
		if p.find(devClock, typed) == nil {
			t.Errorf("%q was not found", typed)
		}
	}
	if p.find(devClock, "AAAA-AAAA") != nil || p.find(devClock, "") != nil {
		t.Fatal("an unknown code was found")
	}
}

// Pending, then slow_down for a poll that comes early (and the interval
// grows), then approved once, then the code is gone.
func TestDevicePollStates(t *testing.T) {
	var p devicePending
	code := startDevice(t, &p, devClock, "a", "h1")
	if res, _, wait := p.poll(devClock, "h1"); res != pollPending || wait != deviceInterval {
		t.Fatalf("first poll = %v %v", res, wait)
	}
	if res, _, wait := p.poll(devClock.Add(time.Second), "h1"); res != pollSlowDown || wait != deviceInterval+deviceSlowDown {
		t.Fatalf("early poll = %v %v", res, wait)
	}
	// The slow-down moved the interval: five seconds after the last poll is early now.
	if res, _, _ := p.poll(devClock.Add(6*time.Second), "h1"); res != pollSlowDown {
		t.Fatalf("poll at the old interval = %v", res)
	}
	at := devClock.Add(30 * time.Second)
	if ok := p.approve(at, code, "h2", "u1", "read", []string{"w1"}, 7); ok {
		t.Fatal("an answer for another request won")
	}
	if ok := p.approve(at, code, "h1", "u1", "read", []string{"w1"}, 7); !ok {
		t.Fatal("answer refused")
	}
	if p.find(at, code) != nil {
		t.Fatal("an answered code is still offered")
	}
	if ok := p.approve(at, code, "h1", "u2", "read", nil, 0); ok {
		t.Fatal("a second answer won")
	}
	if p.cancel(at, code) {
		t.Fatal("a cancel after the approval won")
	}
	res, d, _ := p.poll(at, "h1")
	if res != pollApproved || d.userID != "u1" || len(d.workspaces) != 1 || d.scope != "read" || d.device != "Kitchen" || d.ended != 7 {
		t.Fatalf("approved poll = %v %+v", res, d)
	}
	if res, _, _ := p.poll(at.Add(time.Minute), "h1"); res != pollSlowDown {
		t.Fatalf("a poll while the tokens are made = %v", res)
	}
	// The tokens were made: a later poll asks for them again, as a device does
	// whose answer got lost (device-lost-answer D1). A request with a grant
	// no longer counts as pending.
	d.grantID = "g1"
	p.settle(d)
	if p.size() != 0 {
		t.Fatalf("size after collecting = %d", p.size())
	}
	if res, again, _ := p.poll(at.Add(2*time.Minute), "h1"); res != pollApproved || again.grantID != "g1" {
		t.Fatalf("poll after collecting = %v %+v", res, again)
	}
	// Until the tokens are received and the request is forgotten.
	p.forget("h1")
	if res, _, _ := p.poll(at.Add(3*time.Minute), "h1"); res != pollUnknown {
		t.Fatalf("poll after forgetting = %v", res)
	}
	if p.size() != 0 {
		t.Fatalf("size = %d", p.size())
	}
}

func TestDevicePollDenied(t *testing.T) {
	var p devicePending
	code := startDevice(t, &p, devClock, "a", "h1")
	if !p.cancel(devClock, code) {
		t.Fatal("cancel refused")
	}
	if res, _, _ := p.poll(devClock, "h1"); res != pollDenied {
		t.Fatalf("poll = %v", res)
	}
	if res, _, _ := p.poll(devClock.Add(time.Minute), "h1"); res != pollUnknown {
		t.Fatalf("poll after the denial = %v", res)
	}
	if p.find(devClock, code) != nil {
		t.Fatal("a cancelled code is still offered")
	}
}

// After ten minutes the poll says expired once and the user code is unknown
// already; an expired request nobody polls is swept by the next start.
func TestDeviceExpiry(t *testing.T) {
	var p devicePending
	code := startDevice(t, &p, devClock, "a", "h1")
	startDevice(t, &p, devClock, "a", "h2")
	late := devClock.Add(deviceCodeTTL)
	if p.find(late, code) != nil {
		t.Fatal("an expired code is offered")
	}
	if ok := p.approve(late, code, "h1", "u1", "read", nil, 0); ok {
		t.Fatal("an expired code was answered")
	}
	if res, _, _ := p.poll(late, "h1"); res != pollExpired {
		t.Fatalf("expired poll = %v", res)
	}
	if res, _, _ := p.poll(late, "h1"); res != pollUnknown {
		t.Fatalf("second expired poll = %v", res)
	}
	startDevice(t, &p, late.Add(deviceKeepExpired+time.Second), "a", "h3")
	if p.size() != 1 {
		t.Fatalf("size after the sweep = %d", p.size())
	}
}

// The bounds: 20 per address, 500 on the server, and room again once one goes.
func TestDeviceBounds(t *testing.T) {
	var p devicePending
	for i := range devicePendingPerAddress {
		startDevice(t, &p, devClock, "a", fmt.Sprintf("a%d", i))
	}
	if _, err := p.start(devClock, "a", "extra", "x", "read", nil); err != errDeviceFullAddress {
		t.Fatalf("21st for one address: %v", err)
	}
	startDevice(t, &p, devClock, "b", "b0")
	for i := p.size(); i < devicePendingTotal; i++ {
		startDevice(t, &p, devClock, fmt.Sprintf("k%d", i), fmt.Sprintf("k%d", i))
	}
	if _, err := p.start(devClock, "fresh", "over", "x", "read", nil); err != errDeviceFull {
		t.Fatalf("501st: %v", err)
	}
	if res, _, _ := p.poll(devClock.Add(deviceCodeTTL), "a0"); res != pollExpired {
		t.Fatal("a0 should have expired")
	}
	if _, err := p.start(devClock, "a", "again", "x", "read", nil); err != nil {
		t.Fatalf("a request that expired and was polled frees its slot: %v", err)
	}
	if _, err := p.start(devClock, "z", "over2", "x", "read", nil); err != errDeviceFull {
		t.Fatalf("the freed slot was taken: %v", err)
	}
	if _, err := p.start(devClock.Add(deviceCodeTTL+deviceKeepExpired+time.Second), "a", "later", "x", "read", nil); err != nil {
		t.Fatalf("after the sweep: %v", err)
	}
}

// Under concurrent polls of an approved request exactly one caller collects it.
func TestDeviceCollectedOnce(t *testing.T) {
	var p devicePending
	code := startDevice(t, &p, devClock, "a", "h1")
	if ok := p.approve(devClock, code, "h1", "u1", "read", nil, 0); !ok {
		t.Fatal("answer refused")
	}
	var wg sync.WaitGroup
	var won atomic.Int32
	start := make(chan struct{})
	for range 32 {
		wg.Go(func() {
			<-start
			if res, _, _ := p.poll(devClock, "h1"); res == pollApproved {
				won.Add(1)
			}
		})
	}
	close(start)
	wg.Wait()
	if won.Load() != 1 {
		t.Fatalf("%d polls collected the tokens", won.Load())
	}
}

// slow_down adds five seconds each time and stops at a minute.
func TestDeviceSlowDownIsCapped(t *testing.T) {
	var p devicePending
	startDevice(t, &p, devClock, "a", "h1")
	p.poll(devClock, "h1")
	var wait time.Duration
	now := devClock
	for range 20 {
		now = now.Add(time.Second)
		if res, _, w := p.poll(now, "h1"); res != pollSlowDown {
			t.Fatalf("poll = %v", res)
		} else {
			wait = w
		}
	}
	if wait != deviceSlowDownMax {
		t.Fatalf("interval = %v, want %v", wait, deviceSlowDownMax)
	}
}

// An approval given in the last seconds can be collected for two minutes
// after the lifetime; after that, or once an expiry or refusal was answered,
// the device code is unknown.
func TestDeviceApprovalCollectedAfterExpiry(t *testing.T) {
	var p devicePending
	code := startDevice(t, &p, devClock, "a", "h1")
	if ok := p.approve(devClock.Add(deviceCodeTTL-time.Second), code, "h1", "u1", "read", nil, 0); !ok {
		t.Fatal("approval refused")
	}
	if res, _, _ := p.poll(devClock.Add(deviceCodeTTL+deviceKeepExpired-time.Second), "h1"); res != pollApproved {
		t.Fatalf("a slow device's poll = %v", res)
	}
	// Its tokens are being made until the request is settled or forgotten.
	p.forget("h1")

	startDevice(t, &p, devClock, "a", "h2")
	if res, _, _ := p.poll(devClock.Add(deviceCodeTTL+deviceKeepExpired), "h2"); res != pollUnknown {
		t.Fatalf("a poll after the keep time = %v", res)
	}
	if p.size() != 0 {
		t.Fatalf("size = %d", p.size())
	}
}

// A full map keeps every entry it holds: a start that is refused removes none.
func TestDeviceFullMapKeepsEntries(t *testing.T) {
	var p devicePending
	for i := range devicePendingTotal {
		startDevice(t, &p, devClock, fmt.Sprintf("k%d", i), fmt.Sprintf("k%d", i))
	}
	for range 5 {
		if _, err := p.start(devClock, "new", "over", "x", "read", nil); err != errDeviceFull {
			t.Fatalf("start on a full map: %v", err)
		}
	}
	if p.size() != devicePendingTotal {
		t.Fatalf("size = %d", p.size())
	}
	if res, _, _ := p.poll(devClock, "k0"); res != pollPending {
		t.Fatalf("the oldest entry = %v", res)
	}
}

// A sign-in whose device has its tokens waits for nobody: it leaves the bounds
// of 20 per address and 500 in total, is found by its device code only, and is
// swept like a waiting one (device-lost-answer D2).
func TestDeviceCollectedLeavesTheBounds(t *testing.T) {
	var p devicePending
	for i := range devicePendingPerAddress {
		hash := fmt.Sprintf("a%d", i)
		code := startDevice(t, &p, devClock, "a", hash)
		if !p.approve(devClock, code, hash, "u1", "read", nil, 0) {
			t.Fatal("answer refused")
		}
		res, d, _ := p.poll(devClock, hash)
		if res != pollApproved {
			t.Fatalf("poll = %v", res)
		}
		d.grantID = "g" + hash
		p.settle(d)
		if p.find(devClock, code) != nil {
			t.Fatal("a collected code is still offered")
		}
	}
	if _, err := p.start(devClock, "a", "extra", "x", "read", nil); err != nil {
		t.Fatalf("a 21st start for an address whose sign-ins were collected: %v", err)
	}
	if p.size() != 1 {
		t.Fatalf("size = %d", p.size())
	}
	late := devClock.Add(deviceCodeTTL + deviceKeepExpired + time.Second)
	if res, _, _ := p.poll(late, "a0"); res != pollUnknown {
		t.Fatalf("a poll after the keep time = %v", res)
	}
	startDevice(t, &p, late, "a", "later")
	if len(p.collected) != 0 {
		t.Fatalf("%d collected sign-ins survived the sweep", len(p.collected))
	}
}

// A failed hand-out puts the approval back, so the device's next poll makes
// the tokens again; one that never made a grant stays waiting.
func TestDeviceSettleWithoutAGrant(t *testing.T) {
	var p devicePending
	code := startDevice(t, &p, devClock, "a", "h1")
	if !p.approve(devClock, code, "h1", "u1", "read", nil, 0) {
		t.Fatal("answer refused")
	}
	res, d, _ := p.poll(devClock, "h1")
	if res != pollApproved {
		t.Fatalf("poll = %v", res)
	}
	p.settle(d)
	if p.size() != 1 {
		t.Fatalf("size = %d", p.size())
	}
	if res, _, _ := p.poll(devClock.Add(time.Minute), "h1"); res != pollApproved {
		t.Fatalf("poll after a failed hand-out = %v", res)
	}
}
