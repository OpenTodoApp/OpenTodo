package push

import (
	"context"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/notify"
	"github.com/OpenTodoApp/opentodo/internal/pushrelay"
)

// noticeEnv is an iPhone of u1 registered with the relay, and the push service
// that hands it its events (OpenSpec change iphone-notices).
func noticeEnv(t *testing.T) (*appleEnv, *Service, *AppleDevice) {
	t.Helper()
	e := newAppleEnv(t)
	s := e.service()
	s.SetNotices(e.apple)
	d, err := e.apple.Register(context.Background(), "u1", "sess1", appleInput("phone"))
	if err != nil {
		t.Fatal(err)
	}
	e.apply(t, "u1", map[string]map[string]any{"task:task-call-bank": {"title": "Call the bank"}})
	return e, s, d
}

func noticePushes(e *appleEnv) (n int) {
	for _, p := range e.relay.APNs.Pushes() {
		if strings.Contains(p.Body, "opentodo.notice") {
			n++
		}
	}
	return n
}

// A kind the iPhone chose is kept, woken with a generic notice, and fetched
// once; the relay and Apple see neither the kind nor the task.
func TestNoticeReachesTheIPhone(t *testing.T) {
	e, s, d := noticeEnv(t)
	ctx := context.Background()
	s.Assigned(ctx, notify.Assigned{AssigneeID: "u1", TaskID: "task-call-bank", ActorName: "Kim", TaskTitle: "Call the bank"})
	s.inflight.Wait()
	if err := e.apple.SendWakes(ctx); err != nil {
		t.Fatal(err)
	}
	if n := noticePushes(e); n != 0 {
		t.Fatalf("a wake for a kind the iPhone did not choose: %d", n)
	}
	got, _ := e.apple.Device(ctx, "u1", d.ID)
	if got.PendingNoticeAt != nil {
		t.Fatal("a notice queued for a kind not chosen")
	}

	if _, err := e.apple.SetNotify(ctx, "u1", d.ID, NotifyPatch{Assigned: true}); err != nil {
		t.Fatal(err)
	}
	if _, err := e.apple.SetNotify(ctx, "u2", d.ID, NotifyPatch{Assigned: true}); err != ErrNotFound {
		t.Fatalf("another user's registration: %v", err)
	}
	s.Assigned(ctx, notify.Assigned{AssigneeID: "u1", TaskID: "task-call-bank", ActorName: "Kim", TaskTitle: "Call the bank"})
	s.Mentioned(ctx, notify.Mentioned{RecipientID: "u1", TaskID: "task-call-bank", ActorName: "Kim", TaskTitle: "Call the bank"})
	s.inflight.Wait()
	// Gathered for a moment, then one wake.
	if err := e.apple.SendWakes(ctx); err != nil {
		t.Fatal(err)
	}
	if n := noticePushes(e); n != 0 {
		t.Fatalf("woken before the events settled: %d", n)
	}
	*e.clock = e.clock.Add(noticeSettle)
	if err := e.apple.SendWakes(ctx); err != nil {
		t.Fatal(err)
	}
	if n := noticePushes(e); n != 1 {
		t.Fatalf("%d notice pushes, want 1", n)
	}
	for _, body := range e.tap.bodies {
		if strings.Contains(body, "assigned") || strings.Contains(body, "task-call-bank") || strings.Contains(body, "Kim") {
			t.Fatalf("the relay learned what happened: %s", body)
		}
	}
	for _, p := range e.relay.APNs.Pushes() {
		if strings.Contains(p.Body, "Call the bank") || strings.Contains(p.Body, "Kim") || strings.Contains(p.Body, "assigned") {
			t.Fatalf("Apple received content: %+v", p)
		}
	}

	d, _ = e.apple.Device(ctx, "u1", d.ID)
	items, more, err := e.apple.Notices(ctx, d)
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != 1 || more != 0 || items[0].Type != "assigned" || items[0].ActorName != "Kim" || items[0].Title != "Call the bank" || items[0].TaskID != "task-call-bank" {
		t.Fatalf("notices %+v more %d", items, more)
	}
	if items, _, _ := e.apple.Notices(ctx, d); len(items) != 0 {
		t.Fatalf("fetched twice: %+v", items)
	}
}

// Without titles on the device, or on an encrypted account, a notice names
// no title; a notice about a task that is gone is not answered.
func TestNoticeLeavesOutWhatIsNotAllowed(t *testing.T) {
	e, s, d := noticeEnv(t)
	ctx := context.Background()
	if _, err := e.apple.SetNotify(ctx, "u1", d.ID, NotifyPatch{Assigned: true}); err != nil {
		t.Fatal(err)
	}
	assign := func(task string) {
		s.Assigned(ctx, notify.Assigned{AssigneeID: "u1", TaskID: task, ActorName: "Kim", TaskTitle: "Call the bank"})
		s.inflight.Wait()
	}
	d.IncludeContent = false
	assign("task-call-bank")
	if items, _, _ := e.apple.Notices(ctx, d); len(items) != 1 || items[0].Title != "" {
		t.Fatalf("without titles: %+v", items)
	}
	d.IncludeContent = true
	if _, err := e.db.Exec(`INSERT INTO encryption_keys(user_id,version,kdf,salt,iterations,wrapped_passphrase,wrapped_recovery,created_at,updated_at) VALUES('u1',1,1,'s',1,'p','r',1,1)`); err != nil {
		t.Fatal(err)
	}
	assign("task-call-bank")
	if items, _, _ := e.apple.Notices(ctx, d); len(items) != 1 || items[0].Title != "" {
		t.Fatalf("encrypted account: %+v", items)
	}
	assign("task-nobody-has")
	if items, _, _ := e.apple.Notices(ctx, d); len(items) != 0 {
		t.Fatalf("a task the user cannot see: %+v", items)
	}
}

// Many events at once: the newest few are answered and the rest counted, and
// the wakes stay under the relay's notice caps without asking it.
func TestNoticeBurst(t *testing.T) {
	e, s, d := noticeEnv(t)
	ctx := context.Background()
	if _, err := e.apple.SetNotify(ctx, "u1", d.ID, NotifyPatch{Assigned: true}); err != nil {
		t.Fatal(err)
	}
	for range 30 {
		s.Assigned(ctx, notify.Assigned{AssigneeID: "u1", TaskID: "task-call-bank", ActorName: "Kim", TaskTitle: "Call the bank"})
	}
	s.inflight.Wait()
	*e.clock = e.clock.Add(noticeSettle)
	if err := e.apple.SendWakes(ctx); err != nil {
		t.Fatal(err)
	}
	if n := noticePushes(e); n != 1 {
		t.Fatalf("%d wakes for one burst", n)
	}
	items, more, _ := e.apple.Notices(ctx, d)
	if len(items) != NoticesAnswered || more != maxNotices-NoticesAnswered {
		t.Fatalf("%d answered, %d more", len(items), more)
	}
	// One notice a minute for an hour: the device's hourly cap is never asked past.
	for range 60 {
		*e.clock = e.clock.Add(time.Minute)
		s.Assigned(ctx, notify.Assigned{AssigneeID: "u1", TaskID: "task-call-bank", ActorName: "Kim", TaskTitle: "Call the bank"})
		s.inflight.Wait()
		*e.clock = e.clock.Add(noticeSettle)
		if err := e.apple.SendWakes(ctx); err != nil {
			t.Fatal(err)
		}
	}
	if n := noticePushes(e); n > pushrelay.NoticePerDeviceHour+1 {
		t.Fatalf("%d notice wakes in an hour", n)
	}
	for _, body := range e.tap.answers {
		if body == http.StatusTooManyRequests {
			t.Fatal("the relay had to refuse a notice wake")
		}
	}
}

// An older relay that does not know the kind: the notice waits, nothing counts
// as a failure, and reminders go on.
func TestNoticeOlderRelay(t *testing.T) {
	e, s, d := noticeEnv(t)
	ctx := context.Background()
	if _, err := e.apple.SetNotify(ctx, "u1", d.ID, NotifyPatch{Assigned: true}); err != nil {
		t.Fatal(err)
	}
	e.tap.refuseKind = pushrelay.KindNotice
	s.Assigned(ctx, notify.Assigned{AssigneeID: "u1", TaskID: "task-call-bank", ActorName: "Kim", TaskTitle: "Call the bank"})
	s.inflight.Wait()
	*e.clock = e.clock.Add(noticeSettle)
	if err := e.apple.SendWakes(ctx); err != nil {
		t.Fatal(err)
	}
	got, _ := e.apple.Device(ctx, "u1", d.ID)
	if got.Failures != 0 || got.NoticeHeld <= e.clock.UnixMilli() {
		t.Fatalf("failures %d, held until %d", got.Failures, got.NoticeHeld)
	}
	if res, _, _ := e.apple.Wake(ctx, got, pushrelay.KindDue); res != WakeSent {
		t.Fatalf("a reminder after the refused notice: %v", res)
	}
}

// Every kind off: the waiting notices go too.
func TestNoticeKindsOff(t *testing.T) {
	e, s, d := noticeEnv(t)
	ctx := context.Background()
	if _, err := e.apple.SetNotify(ctx, "u1", d.ID, NotifyPatch{Assigned: true}); err != nil {
		t.Fatal(err)
	}
	s.Assigned(ctx, notify.Assigned{AssigneeID: "u1", TaskID: "task-call-bank", ActorName: "Kim", TaskTitle: "Call the bank"})
	s.inflight.Wait()
	got, err := e.apple.SetNotify(ctx, "u1", d.ID, NotifyPatch{})
	if err != nil || got.Notify.Assigned || !got.Notify.Reminder {
		t.Fatalf("%+v %v", got, err)
	}
	if items, _, _ := e.apple.Notices(ctx, got); len(items) != 0 {
		t.Fatalf("notices stayed: %+v", items)
	}
	// A renewal keeps the kinds.
	if _, err := e.apple.SetNotify(ctx, "u1", d.ID, NotifyPatch{Assigned: true}); err != nil {
		t.Fatal(err)
	}
	in := appleInput("phone")
	in.DueToken = ""
	renewed, err := e.apple.Register(ctx, "u1", "sess1", in)
	if err != nil {
		t.Fatal(err)
	}
	if again, _ := e.apple.Device(ctx, "u1", renewed.ID); !again.Notify.Assigned || renewed.ID != d.ID {
		t.Fatalf("renewal lost the kinds: %+v", again.Notify)
	}
}
