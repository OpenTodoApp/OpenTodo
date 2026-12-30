package push

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/pushrelay"
	"github.com/OpenTodoApp/opentodo/internal/pushrelay/relaytest"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// wakeEnv is an iPhone of u1 ("phone", op-log device "phone") whose schedule
// is current, with the server's hooks wired as internal/tenant/services does.
type wakeEnv struct {
	*appleEnv
	svc *Service
	dev *AppleDevice
}

func newWakeEnv(t *testing.T) *wakeEnv {
	e := &wakeEnv{appleEnv: newAppleEnv(t)}
	ctx := context.Background()
	e.sync.SetObserver(func(ctx context.Context, ch []opsync.Change) {
		if err := e.apple.Observe(ctx, ch); err != nil {
			t.Error(err)
		}
	})
	e.svc = e.service()
	e.svc.AddReminderHook(func(ctx context.Context, r DueReminder) {
		if err := e.apple.ReminderDue(ctx, r); err != nil {
			t.Error(err)
		}
	})
	e.apply(t, "u1", map[string]map[string]any{"task:t1": {"title": "Bank", "completed_at": nil, "deleted_at": nil}})
	d, err := e.apple.Register(ctx, "u1", "sess1", appleInput("phone"))
	if err != nil {
		t.Fatal(err)
	}
	e.dev = d
	e.report(t)
	return e
}

// report is the phone saying its schedule is current, for seven days.
func (e *wakeEnv) report(t *testing.T) bool {
	t.Helper()
	ctx := context.Background()
	cur, err := e.sync.Cursor(ctx, "u1")
	if err != nil {
		t.Fatal(err)
	}
	renew, err := e.apple.ReportSchedule(ctx, "u1", e.dev.ID, cur, e.clock.Add(7*24*time.Hour).UnixMilli())
	if err != nil {
		t.Fatal(err)
	}
	return renew
}

// advance moves the server's and the relay's clock.
func (e *wakeEnv) advance(d time.Duration) {
	*e.clock = e.clock.Add(d)
	e.relay.Clock.Add(d)
}

// kinds lists the wakes the relay received, in order.
func (e *wakeEnv) kinds() (out []string) {
	e.tap.mu.Lock()
	defer e.tap.mu.Unlock()
	for i, p := range e.tap.paths {
		if p == "/v1/wake" {
			var b struct{ Kind string }
			_ = json.Unmarshal([]byte(e.tap.bodies[i]), &b)
			out = append(out, b.Kind)
		}
	}
	return out
}

func (e *wakeEnv) want(t *testing.T, step string, kinds ...string) {
	t.Helper()
	if got := e.kinds(); strings.Join(got, " ") != strings.Join(kinds, " ") {
		t.Fatalf("%s: the relay got %v, want %v", step, got, kinds)
	}
}

func (e *wakeEnv) send(t *testing.T) {
	t.Helper()
	if err := e.apple.SendWakes(context.Background()); err != nil {
		t.Fatal(err)
	}
}

func (e *wakeEnv) tick(t *testing.T) {
	t.Helper()
	if _, err := e.svc.Tick(context.Background()); err != nil {
		t.Fatal(err)
	}
}

func (e *wakeEnv) next(t *testing.T) (time.Duration, bool) {
	t.Helper()
	at, ok, err := e.apple.NextWake(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	return at.Sub(*e.clock), ok
}

func (e *wakeEnv) clearQueue(t *testing.T) {
	t.Helper()
	if _, err := e.db.Exec(`UPDATE apple_devices SET pending_refresh_at = NULL`); err != nil {
		t.Fatal(err)
	}
}

func TestRefreshCoalesced(t *testing.T) {
	e := newWakeEnv(t)
	if _, ok := e.next(t); ok {
		t.Fatal("a wake waits before any change")
	}
	in := func(d time.Duration) int64 { return e.clock.Add(d).UnixMilli() }
	// Ten edits within five minutes: one now, one at the end of the window.
	e.reminder(t, "u1", "r0", "t1", in(time.Hour))
	if d, ok := e.next(t); !ok || d != refreshSettle {
		t.Fatalf("the first refresh waits %v %v", d, ok)
	}
	e.advance(refreshSettle)
	e.send(t)
	e.want(t, "first edit", "refresh")
	for i := 1; i < 10; i++ {
		e.advance(20 * time.Second)
		e.reminder(t, "u1", fmt.Sprintf("r%d", i), "t1", in(time.Hour))
		e.send(t)
	}
	e.want(t, "within the window", "refresh")
	if d, ok := e.next(t); !ok || d <= 0 || d > RefreshEvery {
		t.Fatalf("the second refresh waits %v %v", d, ok)
	}
	e.advance(RefreshEvery)
	e.send(t)
	e.want(t, "after the window", "refresh", "refresh")
	if _, ok := e.next(t); ok {
		t.Fatal("a third refresh waits without a change")
	}
	// A device that reports an up-to-date schedule needs no refresh.
	e.advance(RefreshEvery)
	e.reminder(t, "u1", "r1", "t1", in(2*time.Hour))
	e.report(t)
	if _, ok := e.next(t); ok {
		t.Fatal("a refresh waits for a device that is up to date")
	}
}

func TestRefreshOnlyForUpcomingReminders(t *testing.T) {
	e := newWakeEnv(t)
	at := func(d time.Duration) int64 { return e.clock.Add(d).UnixMilli() }
	set := func(key string, f map[string]any) func() {
		return func() { e.apply(t, "u1", map[string]map[string]any{key: f}) }
	}
	e.apply(t, "u1", map[string]map[string]any{"task:quiet": {"title": "No reminder", "completed_at": nil, "deleted_at": nil}})
	e.apply(t, "u1", map[string]map[string]any{"task:daily": {"title": "Daily", "recurrence": "every day", "completed_at": nil, "deleted_at": nil}})
	e.reminder(t, "u1", "soon", "t1", at(time.Hour))
	e.reminder(t, "u1", "far", "quiet", at(20*24*time.Hour))
	e.reminder(t, "u1", "past", "quiet", at(-time.Hour))
	e.reminder(t, "u1", "rep", "daily", at(-time.Hour))
	for _, c := range []struct {
		name string
		do   func()
		want bool
	}{
		{"a task without an upcoming reminder", set("task:quiet", map[string]any{"title": "x"}), false},
		{"its task", set("task:t1", map[string]any{"title": "Bank, today"}), true},
		{"a repeating task whose reminder fired", set("task:daily", map[string]any{"title": "y"}), true},
		{"a delivery the server noted", set("reminder:soon", map[string]any{"delivered_at": at(0)}), false},
		{"a dismissal", set("reminder:soon", map[string]any{"dismissed_at": at(time.Minute)}), true},
		{"moved out of the window", set("reminder:soon", map[string]any{"fire_at": at(30 * 24 * time.Hour)}), true},
		{"moved while out of it", set("reminder:soon", map[string]any{"fire_at": at(31 * 24 * time.Hour)}), false},
		{"moved back in", set("reminder:soon", map[string]any{"fire_at": at(24 * time.Hour)}), true},
		{"deleted", set("reminder:soon", map[string]any{"deleted_at": at(0)}), true},
		{"the task of a deleted reminder", set("task:t1", map[string]any{"title": "z"}), false},
		{"a location reminder", set("reminder:home", map[string]any{"task_id": "t1", "kind": "arrive", "fire_at": nil}), false},
	} {
		e.clearQueue(t)
		c.do()
		if _, ok := e.next(t); ok != c.want {
			t.Errorf("%s: a refresh waits: %v, want %v", c.name, ok, c.want)
		}
	}
	// Another account's reminder wakes nobody here.
	e.clearQueue(t)
	e.apply(t, "u2", map[string]map[string]any{"task:u2t": {"title": "Theirs", "completed_at": nil, "deleted_at": nil}})
	e.reminder(t, "u2", "u2r", "u2t", at(time.Hour))
	if _, ok := e.next(t); ok {
		t.Fatal("another account's reminder queued a refresh")
	}
	// Off: nothing is queued and nothing is due.
	e.on = false
	e.reminder(t, "u1", "off", "t1", at(time.Hour))
	e.on = true
	if _, ok := e.next(t); ok {
		t.Fatal("a refresh was queued while the switch was off")
	}
}

func TestRefreshSkipsOrigin(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	if _, err := e.apple.Register(ctx, "u1", "sess1", appleInput("devA")); err != nil { // apply() writes as devA
		t.Fatal(err)
	}
	e.reminder(t, "u1", "r1", "t1", e.clock.Add(time.Hour).UnixMilli())
	var waiting string
	if err := e.db.QueryRow(`SELECT group_concat(device_id) FROM apple_devices WHERE pending_refresh_at IS NOT NULL`).Scan(&waiting); err != nil {
		t.Fatal(err)
	}
	if waiting != "phone" {
		t.Fatalf("a refresh waits for %q, want only the other device", waiting)
	}
}

func TestRefreshNotRetried(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	e.relay.APNs.Answer(func(relaytest.Push) (int, string) { return 503, "ServiceUnavailable" })
	e.reminder(t, "u1", "r1", "t1", e.clock.Add(time.Hour).UnixMilli())
	e.advance(refreshSettle)
	if err := e.apple.SendWakes(ctx); err == nil {
		t.Fatal("a failed wake was not reported")
	}
	if _, ok := e.next(t); ok {
		t.Fatal("a failed refresh is tried again")
	}
	// The next change wakes again, spaced as after a success: the phone may have
	// got the one that failed.
	e.relay.APNs.Answer(nil)
	e.reminder(t, "u1", "r2", "t1", e.clock.Add(time.Hour).UnixMilli())
	if d, ok := e.next(t); !ok || d != RefreshEvery {
		t.Fatalf("after a failure the next refresh waits %v %v", d, ok)
	}
}

// share makes the task "shared" one of a project of u1 and u2.
func (e *wakeEnv) share(t *testing.T) {
	t.Helper()
	e.apply(t, "u1", map[string]map[string]any{"project:p1": {"name": "Home", "deleted_at": nil}})
	e.apply(t, "u1", map[string]map[string]any{"task:shared": {"title": "Shared", "project_id": "p1", "completed_at": nil, "deleted_at": nil}})
	for _, uid := range []string{"u1", "u2"} {
		if _, err := e.db.Exec(`INSERT INTO project_members(project_id, user_id, role, created_at) VALUES('p1', ?, 'editor', 1)`, uid); err != nil {
			t.Fatal(err)
		}
	}
	for _, q := range []string{`UPDATE op_scopes SET scope_id = 'project:p1' WHERE seq IN (SELECT seq FROM ops WHERE entity_id = 'shared')`,
		`UPDATE scope_fields SET scope_id = 'project:p1' WHERE entity_id = 'shared'`} {
		if _, err := e.db.Exec(q); err != nil {
			t.Fatal(err)
		}
	}
}

// taskChange is what the observer gets for a task another account edited.
func taskChange(uid, scope, id, origin string) []opsync.Change {
	return []opsync.Change{{UserID: uid, ScopeID: scope, Entity: "task", EntityID: id, Origin: origin,
		Fields: map[string]opsync.FieldChange{"title": {From: opsync.JSONOf("a"), To: opsync.JSONOf("b")}}}}
}

// TestRefreshOnlyForVisibleTasks: a reminder names its task by an id its owner
// chose, so a change to a task of that id in a scope they cannot see is not
// theirs to learn of, and neither is one in a project they left.
func TestRefreshOnlyForVisibleTasks(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	e.share(t)
	e.reminder(t, "u1", "spy", "theirs", e.clock.Add(time.Hour).UnixMilli())
	e.reminder(t, "u1", "r1", "shared", e.clock.Add(time.Hour).UnixMilli())
	observe := func(step string, want bool, ch []opsync.Change) {
		t.Helper()
		e.clearQueue(t)
		if err := e.apple.Observe(ctx, ch); err != nil {
			t.Fatal(err)
		}
		if _, ok := e.next(t); ok != want {
			t.Errorf("%s: a refresh waits: %v, want %v", step, ok, want)
		}
	}
	observe("a private task of another account", false, taskChange("u2", "user:u2", "theirs", "x"))
	observe("a shared task", true, taskChange("u2", "project:p1", "shared", "x"))
	// Another account writing under this phone's device name silences nothing.
	observe("a borrowed device name", true, taskChange("u2", "project:p1", "shared", "phone"))
	observe("the phone's own change", false, taskChange("u1", "project:p1", "shared", "phone"))
	if _, err := e.db.Exec(`DELETE FROM project_members WHERE user_id = 'u1'`); err != nil {
		t.Fatal(err)
	}
	observe("a project the user left", false, taskChange("u2", "project:p1", "shared", "x"))
}

// TestDueDespiteABorrowedDeviceName: a member reopening a shared task under the
// phone's device name still makes the phone's schedule stale.
func TestDueDespiteABorrowedDeviceName(t *testing.T) {
	e := newWakeEnv(t)
	e.share(t)
	e.reminder(t, "u1", "r1", "shared", e.clock.Add(time.Minute).UnixMilli())
	e.report(t)
	insert := func(uid, scope, device string) {
		t.Helper()
		res, err := e.db.Exec(`INSERT INTO ops(user_id, op_id, entity, entity_id, field, value, ts, device, received_at)
			VALUES(?, ?, 'task', 'shared', 'completed_at', 'null', 1, ?, 1)`, uid, uid+scope+device, device)
		if err != nil {
			t.Fatal(err)
		}
		seq, _ := res.LastInsertId()
		if _, err := e.db.Exec(`INSERT INTO op_scopes(seq, scope_id) VALUES(?, ?)`, seq, scope); err != nil {
			t.Fatal(err)
		}
	}
	due := DueReminder{UserID: "u1", ID: "r1", TaskID: "shared", FireAt: e.clock.Add(time.Minute).UnixMilli()}
	stale := func() bool {
		t.Helper()
		d, err := e.apple.Device(context.Background(), "u1", e.dev.ID)
		if err != nil {
			t.Fatal(err)
		}
		s, err := e.apple.mayMiss(context.Background(), d, due)
		if err != nil {
			t.Fatal(err)
		}
		return s
	}
	insert("u1", "project:p1", "phone")
	insert("u2", "user:u2", "x")
	if stale() {
		t.Fatal("the phone's own change, or one it cannot see, made its schedule stale")
	}
	insert("u2", "project:p1", "phone")
	if !stale() {
		t.Fatal("another member's change under the phone's device name was taken for the phone's")
	}
}

func TestRefreshWhenARepeatEnds(t *testing.T) {
	e := newWakeEnv(t)
	past := e.clock.Add(-time.Hour).UnixMilli()
	e.apply(t, "u1", map[string]map[string]any{"task:daily": {"title": "Daily", "recurrence": "every day", "completed_at": nil, "deleted_at": nil}})
	e.reminder(t, "u1", "rep", "daily", past)
	e.reminder(t, "u1", "nag", "t1", past)
	e.apply(t, "u1", map[string]map[string]any{"reminder:nag": {"repeat_minutes": 15}})
	for key, f := range map[string]map[string]any{"task:daily": {"recurrence": nil}, "reminder:nag": {"repeat_minutes": nil}} {
		e.clearQueue(t)
		e.apply(t, "u1", map[string]map[string]any{key: f})
		if _, ok := e.next(t); !ok {
			t.Errorf("%s stopped repeating and no refresh waits", key)
		}
	}
}

// TestNothingSentAfterSignOut: a registration removed while the run was busy
// with another gets nothing.
func TestNothingSentAfterSignOut(t *testing.T) {
	e := newWakeEnv(t)
	e.reminder(t, "u1", "r1", "t1", e.clock.UnixMilli())
	e.tick(t)
	if _, err := e.db.Exec(`UPDATE sessions SET expires_at = 1 WHERE token_hash = 'sess1'`); err != nil {
		t.Fatal(err)
	}
	if err := e.apple.sendQueued(context.Background(), e.dev.ID); err != nil {
		t.Fatal(err)
	}
	e.want(t, "after the session ended")
}

// during runs f while the relay handles the next wake.
func (e *wakeEnv) during(f func()) {
	next := e.tap.next
	e.tap.next = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		e.tap.next = next
		next.ServeHTTP(w, r)
		f()
	})
}

func TestOneDueForFiringsDuringTheSend(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	at := e.clock.UnixMilli()
	e.reminder(t, "u1", "r1", "t1", at)
	e.tick(t)
	e.clearQueue(t)
	e.during(func() {
		e.advance(10 * time.Second)
		if err := e.apple.queueDue(ctx, e.dev.ID, at+5_000); err != nil {
			t.Error(err)
		}
	})
	e.send(t)
	e.send(t)
	e.want(t, "a firing during the send", "due")
	if _, ok := e.next(t); ok {
		t.Fatal("the covered firing still waits")
	}
	// A firing after the send is its own wake.
	e.during(func() {
		if err := e.apple.queueDue(ctx, e.dev.ID, e.clock.Add(2*time.Minute).UnixMilli()); err != nil {
			t.Error(err)
		}
	})
	if err := e.apple.queueDue(ctx, e.dev.ID, e.clock.UnixMilli()); err != nil {
		t.Fatal(err)
	}
	e.send(t)
	if d, ok := e.next(t); !ok || d != 2*time.Minute {
		t.Fatalf("the later firing waits %v %v", d, ok)
	}
}

func TestRetryAfterHoldsLaterFirings(t *testing.T) {
	e := newWakeEnv(t)
	real := e.tap.next
	e.tap.next = http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Retry-After", "3000")
		w.WriteHeader(http.StatusTooManyRequests)
	})
	for i := range 10 {
		e.reminder(t, "u1", fmt.Sprintf("r%d", i), "t1", e.clock.UnixMilli())
		e.tick(t)
		e.send(t)
		e.advance(time.Minute)
	}
	// One of each kind: the refresh for the edits, the due wake.
	e.want(t, "ten firings in ten minutes", "due", "refresh")
	d, err := e.apple.Device(context.Background(), "u1", e.dev.ID)
	if err != nil {
		t.Fatal(err)
	}
	if res, err := e.apple.TestDue(context.Background(), d); err != nil || res != WakeLimited {
		t.Fatalf("a test during the hold: %v %v", res, err)
	}
	e.tap.next = real
	e.advance(time.Hour)
	e.reminder(t, "u1", "after", "t1", e.clock.UnixMilli())
	e.tick(t)
	e.clearQueue(t)
	e.send(t)
	e.want(t, "after the hold", "due", "refresh", "due")
}

func TestRetryAfterBounds(t *testing.T) {
	for in, want := range map[string]time.Duration{"": time.Second, "-5": time.Second, "90": 90 * time.Second, "999999999": maxRetryAfter,
		"99999999999999999999999": maxRetryAfter, "9223372036854775807": maxRetryAfter} {
		if got := retryAfter(http.Header{"Retry-After": {in}}); got != want {
			t.Errorf("Retry-After %q is %v, want %v", in, got, want)
		}
	}
}

// TestUnreachableRelayPausesTheRun: a relay that takes no connection is asked
// by one round of workers, not device by device.
func TestUnreachableRelayPausesTheRun(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	for i := range 9 {
		if _, err := e.apple.Register(ctx, "u1", "sess1", appleInput(fmt.Sprintf("p%d", i))); err != nil {
			t.Fatal(err)
		}
	}
	e.reminder(t, "u1", "r1", "t1", e.clock.UnixMilli())
	e.tick(t)
	e.clearQueue(t)
	e.relay.Server.CloseClientConnections()
	e.relay.Server.Close()
	e.dmu.Lock()
	e.dials = 0
	e.dmu.Unlock()
	if err := e.apple.SendWakes(ctx); err == nil {
		t.Fatal("an unreachable relay was not reported")
	}
	e.dmu.Lock()
	n := e.dials
	e.dmu.Unlock()
	if n == 0 || n > wakeWorkers {
		t.Fatalf("%d attempts for 10 devices", n)
	}
	if d, ok := e.next(t); !ok || d != dueRetryPause {
		t.Fatalf("the next attempt waits %v %v", d, ok)
	}
}

// TestRunStopsWithinItsBudget: on a host, a relay that hangs holds up the
// tenant's other jobs no longer than the budget.
func TestRunStopsWithinItsBudget(t *testing.T) {
	e := newWakeEnv(t)
	hang := make(chan struct{})
	t.Cleanup(func() { close(hang) })
	e.tap.next = http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		select {
		case <-hang:
		case <-r.Context().Done():
		}
	})
	e.apple.RunLimit = wakeStartMargin + 200*time.Millisecond
	e.reminder(t, "u1", "r1", "t1", e.clock.UnixMilli())
	e.tick(t)
	started := time.Now()
	if err := e.apple.SendWakes(context.Background()); err == nil {
		t.Fatal("a relay that hangs was not reported")
	}
	if took := time.Since(started); took > e.apple.RunLimit+time.Second {
		t.Fatalf("the run took %v", took)
	}
}

func TestReportKeepsARefreshAskedMeanwhile(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	var end int64
	if err := e.db.QueryRow(`SELECT MAX(seq) FROM ops`).Scan(&end); err != nil {
		t.Fatal(err)
	}
	waits := func(end int64) bool {
		t.Helper()
		if _, err := e.db.Exec(`UPDATE apple_devices SET pending_refresh_at = 5`); err != nil {
			t.Fatal(err)
		}
		if err := e.apple.storeSchedule(ctx, e.dev.ID, end, e.clock.UnixMilli(), true, end); err != nil {
			t.Fatal(err)
		}
		_, ok := e.next(t)
		return ok
	}
	if waits(end) {
		t.Fatal("a current report left a refresh waiting")
	}
	// A change commits after the report was compared with the log.
	e.reminder(t, "u1", "r1", "t1", e.clock.Add(time.Hour).UnixMilli())
	if !waits(end) {
		t.Fatal("a refresh asked for during the report was lost")
	}
}

// TestWrongClockIsNotARefusal: a relay whose clock is far from the server's
// refuses every signature; the registration is good once the clock is right.
func TestWrongClockIsNotARefusal(t *testing.T) {
	e := newWakeEnv(t)
	e.reminder(t, "u1", "r1", "t1", e.clock.UnixMilli())
	e.tick(t)
	e.clearQueue(t)
	right := *e.clock
	e.tap.now = func() time.Time { return right.Add(time.Hour) }
	e.relay.Clock.Add(time.Hour)
	if err := e.apple.SendWakes(context.Background()); err == nil {
		t.Fatal("the refusal was not reported")
	}
	if e.report(t) {
		t.Fatal("a wrong clock asked for renewal")
	}
	e.relay.Clock.Add(-time.Hour)
	e.tap.now = func() time.Time { return *e.clock }
	e.advance(dueRetryPause)
	e.send(t)
	if n := len(e.relay.APNs.Pushes()); n != 1 {
		t.Fatalf("%d pushes once the clock was right", n)
	}
}

func TestRenewalKeepsTheQueueAndTheCaps(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	for i := range pushrelay.DuePerDeviceHour {
		e.reminder(t, "u1", fmt.Sprintf("r%d", i), "t1", e.clock.UnixMilli())
		e.clearQueue(t)
		e.tick(t)
		e.send(t)
		e.advance(time.Minute)
	}
	e.reminder(t, "u1", "later", "t1", e.clock.Add(time.Hour).UnixMilli())
	before, _ := e.apple.Device(ctx, "u1", e.dev.ID)
	d, err := e.apple.Register(ctx, "u1", "sess1", appleInput("phone"))
	if err != nil {
		t.Fatal(err)
	}
	after, err := e.apple.Device(ctx, "u1", d.ID)
	if err != nil {
		t.Fatal(err)
	}
	if after.ScheduleCursor != before.ScheduleCursor || after.ScheduledUntil != before.ScheduledUntil || len(after.DueSent) != pushrelay.DuePerDeviceHour ||
		after.PendingRefreshAt == nil || *after.PendingRefreshAt != *before.PendingRefreshAt || after.LastDueAt != before.LastDueAt || after.Renew {
		t.Fatalf("the renewal lost state: %+v, before %+v", after, before)
	}
}

func TestDueBeforeRefresh(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	if _, err := e.db.Exec(`UPDATE apple_devices SET pending_refresh_at = 1`); err != nil {
		t.Fatal(err)
	}
	other, err := e.apple.Register(ctx, "u2", "sess2", appleInput("theirs"))
	if err != nil {
		t.Fatal(err)
	}
	if err := e.apple.queueDue(ctx, other.ID, e.clock.UnixMilli()); err != nil {
		t.Fatal(err)
	}
	list, err := e.apple.waiting(ctx)
	if err != nil {
		t.Fatal(err)
	}
	e.apple.order(list)
	if len(list) != 2 || list[0].ID != other.ID {
		t.Fatal("an old refresh goes before a reminder that is due")
	}
}

// TestObserveCostFollowsTheChange: an edit looks at the reminders of what it
// names, not at every reminder of every iPhone's owner.
func TestObserveCostFollowsTheChange(t *testing.T) {
	e := newWakeEnv(t)
	var id, parent, unused int
	var detail string
	rows, err := e.db.Query(`EXPLAIN QUERY PLAN `+remindersQuery, `["a"]`, `["t"]`, "user:u1", "user:u1", "user:u1", "user:u1", "user:u1", "user:u1", "user:u1", "u1")
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	for rows.Next() {
		if err := rows.Scan(&id, &parent, &unused, &detail); err != nil {
			t.Fatal(err)
		}
		if strings.Contains(detail, "SCAN scope_fields") || strings.Contains(detail, "SCAN x") || strings.Contains(detail, "SCAN r") ||
			(strings.Contains(detail, "scope_fields") && !strings.Contains(detail, "value=?") && !strings.Contains(detail, "entity_id=?")) {
			t.Errorf("reads more than the change names: %s", detail)
		}
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
}

func TestDueOnlyWhenStale(t *testing.T) {
	e := newWakeEnv(t)
	at := func(d time.Duration) int64 { return e.clock.Add(d).UnixMilli() }
	e.reminder(t, "u1", "known", "t1", at(time.Minute))
	e.report(t)
	e.advance(time.Minute)
	e.tick(t)
	e.send(t)
	e.want(t, "a current schedule")

	// Changed elsewhere after the report.
	e.reminder(t, "u1", "new", "t1", at(time.Minute))
	e.clearQueue(t)
	e.advance(time.Minute)
	e.tick(t)
	e.send(t)
	e.want(t, "a stale schedule", "due")
	e.tick(t)
	e.send(t)
	e.want(t, "the same firing again", "due")

	// Its own change is on its schedule already.
	op := func(id, field string, v any) opsync.Op {
		raw, _ := json.Marshal(v)
		return opsync.Op{ID: id + field, Entity: "reminder", EntityID: id, Field: field, Value: raw, TS: e.clock.UnixMilli(), Device: "phone"}
	}
	if _, err := e.sync.Apply(context.Background(), "u1", []opsync.Op{op("own", "task_id", "t1"), op("own", "kind", "absolute"), op("own", "fire_at", at(time.Minute))}); err != nil {
		t.Fatal(err)
	}
	e.advance(time.Minute)
	e.tick(t)
	e.send(t)
	e.want(t, "the phone's own reminder", "due")

	// Beyond the time the schedule reaches.
	e.reminder(t, "u1", "late", "t1", at(8*24*time.Hour))
	e.report(t)
	e.advance(8 * 24 * time.Hour)
	e.tick(t)
	e.send(t)
	e.want(t, "past the schedule's end", "due", "due")
}

func TestDueStaysUnderCaps(t *testing.T) {
	e := newWakeEnv(t)
	// Two reminders of one minute share a wake; more than the cap an hour is
	// never asked of the relay.
	for i := range 8 {
		e.reminder(t, "u1", fmt.Sprintf("a%d", i), "t1", e.clock.UnixMilli())
		e.reminder(t, "u1", fmt.Sprintf("b%d", i), "t1", e.clock.UnixMilli())
		e.clearQueue(t)
		e.tick(t)
		e.send(t)
		e.advance(time.Minute)
	}
	if n := len(e.kinds()); n != pushrelay.DuePerDeviceHour {
		t.Fatalf("%d due wakes in 8 minutes, want %d", n, pushrelay.DuePerDeviceHour)
	}
	// A day of it stays under the day's cap.
	for i := range 23 * 4 {
		e.advance(15 * time.Minute)
		e.reminder(t, "u1", fmt.Sprintf("d%d", i), "t1", e.clock.UnixMilli())
		e.clearQueue(t)
		e.tick(t)
		e.send(t)
	}
	if n := len(e.kinds()); n != pushrelay.DuePerDeviceDay {
		t.Fatalf("%d due wakes in a day, want %d", n, pushrelay.DuePerDeviceDay)
	}
	if n := len(e.relay.APNs.Pushes()); n != pushrelay.DuePerDeviceDay {
		t.Fatalf("Apple got %d pushes: the relay refused some", n)
	}
}

func TestDueRetryWindow(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	e.relay.APNs.Answer(func(relaytest.Push) (int, string) { return 503, "ServiceUnavailable" })
	e.reminder(t, "u1", "r1", "t1", e.clock.UnixMilli())
	e.clearQueue(t)
	e.tick(t)
	tries := 0
	for range 30 { // 15 minutes
		before := len(e.kinds())
		_ = e.apple.SendWakes(ctx)
		tries += len(e.kinds()) - before
		e.advance(dueRetryPause)
	}
	if tries != int(dueRetryWindow/dueRetryPause)+1 {
		t.Fatalf("%d tries", tries)
	}
	if _, ok := e.next(t); ok {
		t.Fatal("a due wake waits after its window")
	}
	// The relay back within the window: delivered once.
	e.reminder(t, "u1", "r2", "t1", e.clock.UnixMilli())
	e.clearQueue(t)
	e.tick(t)
	_ = e.apple.SendWakes(ctx)
	e.relay.APNs.Answer(nil)
	sent := len(e.relay.APNs.Pushes())
	for range 4 {
		e.advance(dueRetryPause)
		e.send(t)
	}
	if n := len(e.relay.APNs.Pushes()) - sent; n != 1 {
		t.Fatalf("%d pushes once the relay was back", n)
	}
	if d, _ := e.apple.Device(ctx, "u1", e.dev.ID); d.Failures != 0 || d.FailingSince != nil {
		t.Fatalf("failures stay after a success: %+v", d)
	}
}

func TestGoneDeletes(t *testing.T) {
	e := newWakeEnv(t)
	e.relay.APNs.Answer(func(relaytest.Push) (int, string) { return 410, "Unregistered" })
	e.reminder(t, "u1", "r1", "t1", e.clock.UnixMilli())
	e.tick(t)
	e.send(t)
	if list, _ := e.apple.Devices(context.Background(), "u1"); len(list) != 0 {
		t.Fatal("a gone registration stayed")
	}
	var n int
	if _ = e.db.QueryRow(`SELECT COUNT(*) FROM apple_device_wakes`).Scan(&n); n != 0 {
		t.Fatal("its queue stayed")
	}
}

// TestRelayFailureDoesNotDelayWebPush: the reminders job talks to no relay, so
// one that hangs holds up nothing.
func TestRelayFailureDoesNotDelayWebPush(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	f := newFakePush(t)
	if _, _, err := e.svc.Upsert(ctx, "u1", "", f.input("laptop", true)); err != nil {
		t.Fatal(err)
	}
	e.relay.Server.Config.Handler = http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		t.Error("the reminders job reached the relay")
	})
	e.reminder(t, "u1", "r1", "t1", e.clock.UnixMilli())
	e.tick(t)
	f.mu.Lock()
	defer f.mu.Unlock()
	if len(f.got) != 1 {
		t.Fatalf("%d web pushes", len(f.got))
	}
}

func TestRenewAfterKeyRemoval(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	other := relaytest.New(t, *e.clock) // the same relay with another sealing key
	e.tap.next = other.Relay
	e.reminder(t, "u1", "r1", "t1", e.clock.UnixMilli())
	e.tick(t)
	e.send(t)
	e.want(t, "a refused handle", "due")
	if !e.report(t) {
		t.Fatal("a refused handle did not ask for renewal")
	}
	// Nothing more is sent with that handle.
	e.reminder(t, "u1", "r2", "t1", e.clock.Add(time.Hour).UnixMilli())
	if _, ok := e.next(t); ok {
		t.Fatal("a wake waits for a refused handle")
	}
	d, err := e.apple.Register(ctx, "u1", "sess1", appleInput("phone"))
	if err != nil {
		t.Fatal(err)
	}
	e.dev = d
	if e.report(t) {
		t.Fatal("a fresh handle asks for renewal")
	}
}

func TestRenewAfterRelayChange(t *testing.T) {
	e := newWakeEnv(t)
	old := e.apple.url
	e.apple.url = func(ctx context.Context) string { return old(ctx) + "/other" }
	if !e.report(t) {
		t.Fatal("another relay's address did not ask for renewal")
	}
	e.reminder(t, "u1", "r1", "t1", e.clock.UnixMilli())
	e.tick(t)
	e.advance(refreshSettle)
	e.send(t)
	e.want(t, "a handle of another relay")
}

// TestAnAbandonedTestPausesNobody: a person who leaves during a push test does
// not hold up everyone's wakes, and the relay is not blamed.
func TestAnAbandonedTestPausesNobody(t *testing.T) {
	e := newWakeEnv(t)
	ctx, leave := context.WithCancel(context.Background())
	e.during(leave)
	if res, err := e.apple.TestDue(ctx, e.dev); err != nil || res != WakeSent {
		t.Fatalf("the test: %v %v", res, err)
	}
	if _, err := e.db.Exec(`UPDATE apple_devices SET failures = 0`); err != nil {
		t.Fatal(err)
	}
	// A run cut short by its own budget.
	cut, stop := context.WithCancel(context.Background())
	stop()
	if res, _, err := e.apple.Wake(cut, e.dev, "due"); res != WakeFailed || err == nil {
		t.Fatalf("a wake cut short: %v %v", res, err)
	}
	if e.apple.pausedUntil.Load() != 0 {
		t.Fatal("every wake waits after one was cut short")
	}
	if d, _ := e.apple.Device(context.Background(), "u1", e.dev.ID); d.Failures != 0 {
		t.Fatal("the relay was blamed")
	}
}

// TestRenewalAfterAChangeMeanwhile: a renewal on its way neither brings back a
// device that opted out nor replaces the due token of a newer registration.
func TestRenewalAfterAChangeMeanwhile(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	renewal := appleInput("phone")
	renewal.DueToken = ""
	newer := appleInput("phone")
	e.during(func() {
		if _, err := e.apple.Register(ctx, "u1", "sess1", newer); err != nil {
			t.Error(err)
		}
	})
	if _, err := e.apple.Register(ctx, "u1", "sess1", renewal); err != nil {
		t.Fatal(err)
	}
	d, err := e.apple.DeviceForDueToken(ctx, newer.DueToken)
	if err != nil {
		t.Fatalf("the newer due token: %v", err)
	}
	e.during(func() {
		if err := e.apple.Delete(ctx, "u1", d.ID); err != nil {
			t.Error(err)
		}
	})
	if _, err := e.apple.Register(ctx, "u1", "sess1", renewal); !errors.Is(err, ErrNotFound) {
		t.Fatalf("a renewal after the opt-out: %v", err)
	}
	if list, _ := e.apple.Devices(ctx, "u1"); len(list) != 0 {
		t.Fatal("the device came back")
	}
}

// TestRenewalDuringADueSend: the wake on its way still settles the queue and
// counts, and an answer about the old handle says nothing about the new one.
func TestRenewalDuringADueSend(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	renewal := appleInput("phone")
	renewal.DueToken = ""
	renew := func() {
		if _, err := e.apple.Register(ctx, "u1", "sess1", renewal); err != nil {
			t.Error(err)
		}
	}
	e.reminder(t, "u1", "r1", "t1", e.clock.UnixMilli())
	e.tick(t)
	e.clearQueue(t)
	e.during(renew)
	e.send(t)
	e.send(t)
	e.want(t, "a renewal during the send", "due")
	if d, _ := e.apple.Device(ctx, "u1", e.dev.ID); d == nil || len(d.DueSent) != 1 {
		t.Fatalf("the wake was not counted: %+v", d)
	}
	e.relay.APNs.Answer(func(relaytest.Push) (int, string) { return 410, "Unregistered" })
	old, _ := e.apple.Device(ctx, "u1", e.dev.ID)
	e.during(renew)
	if res, _, _ := e.apple.Wake(ctx, old, "due"); res != WakeGone {
		t.Fatalf("the old handle: %v", res)
	}
	if list, _ := e.apple.Devices(ctx, "u1"); len(list) != 1 {
		t.Fatal("the renewed registration went with the old handle")
	}
}

// TestDueAfterAProjectComesBack: the phone leaves out the reminders of archived
// and trashed projects, so one that came back since its report may be missing.
func TestDueAfterAProjectComesBack(t *testing.T) {
	for name, back := range map[string]map[string]map[string]any{
		"unarchived":        {"project:p1": {"archived": false}},
		"a parent restored": {"project:p0": {"deleted_at": nil}},
		"moved out":         {"task:t1": {"project_id": "p2"}},
		"nothing":           {"project:p2": {"archived": false}},
	} {
		t.Run(name, func(t *testing.T) {
			e := newWakeEnv(t)
			e.apply(t, "u1", map[string]map[string]any{
				"project:p0": {"name": "Home", "deleted_at": 1}, "project:p1": {"name": "Bank", "archived": true, "parent_id": "p0"},
				"project:p2": {"name": "Other"}, "task:t1": {"project_id": "p1"}})
			e.reminder(t, "u1", "r1", "t1", e.clock.Add(time.Hour).UnixMilli())
			e.advance(time.Minute)
			e.report(t)
			e.apply(t, "u1", back)
			r := DueReminder{ID: "r1", TaskID: "t1", UserID: "u1", FireAt: e.clock.Add(time.Hour).UnixMilli()}
			d, err := e.apple.Device(context.Background(), "u1", e.dev.ID)
			if err != nil {
				t.Fatal(err)
			}
			if stale, err := e.apple.mayMiss(context.Background(), d, r); err != nil || stale != (name != "nothing") {
				t.Fatalf("stale=%v %v", stale, err)
			}
		})
	}
}

// TestNoRelayWithoutItsAddress: an address that cannot be read is no reason to
// use the project's relay, to drop a wake or to renew.
func TestNoRelayWithoutItsAddress(t *testing.T) {
	e := newWakeEnv(t)
	ctx := context.Background()
	e.apple.url = func(context.Context) string { return "" }
	n := e.tap.count()
	if _, err := e.apple.Register(ctx, "u1", "sess1", appleInput("ipad")); !errors.Is(err, ErrRelayUnreachable) {
		t.Fatalf("register: %v", err)
	}
	if res, _, err := e.apple.Wake(ctx, e.dev, "due"); res != WakeFailed || !errors.Is(err, ErrRelayUnreachable) {
		t.Fatalf("wake: %v %v", res, err)
	}
	if _, err := e.apple.RelayHealth(ctx); !errors.Is(err, ErrRelayUnreachable) {
		t.Fatalf("health: %v", err)
	}
	if e.report(t) {
		t.Fatal("the device was asked to renew")
	}
	if e.tap.count() != n {
		t.Fatal("a relay was asked")
	}
}

// TestNoTestWakeAfterTheSession: an expired session's device is not found.
func TestNoTestWakeAfterTheSession(t *testing.T) {
	e := newWakeEnv(t)
	if _, err := e.db.Exec(`UPDATE sessions SET expires_at = 1 WHERE token_hash = 'sess1'`); err != nil {
		t.Fatal(err)
	}
	if d, err := e.apple.DeviceForCaller(context.Background(), "u1", "phone"); d != nil || err != nil {
		t.Fatalf("%+v %v", d, err)
	}
}
