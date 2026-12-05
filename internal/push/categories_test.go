package push

import (
	"context"
	"encoding/json"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/notify"
)

// push-categories: every push names its category in `type`, reaches only the
// devices that opted in to it, and a posted choice changes only its own keys.

func TestNewSubscriptionGetsReminders(t *testing.T) {
	e := newTestEnv(t)
	sub, _, err := e.service().Upsert(context.Background(), "u1", "", newFakePush(t).input("laptop", false))
	if err != nil || sub.Notify != DefaultNotify || !sub.Notify.Reminder {
		t.Fatalf("new subscription: %+v %v", sub, err)
	}
}

// An older web app posts only the two categories it knows: the others keep
// their stored value, so reminders stay on.
func TestNotifyPatchKeepsMissingKeys(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	f := newFakePush(t)
	in := f.input("laptop", false)
	in.Notify = PatchOf(Notify{Reminder: true, Mentioned: true, Routine: true})
	if _, _, err := s.Upsert(ctx, "u1", "", in); err != nil {
		t.Fatal(err)
	}
	in = f.input("laptop", false)
	var p NotifyPatch
	if err := json.Unmarshal([]byte(`{"assigned":true,"status":false}`), &p); err != nil {
		t.Fatal(err)
	}
	in.Notify = &p
	sub, _, err := s.Upsert(ctx, "u1", "", in)
	if err != nil || sub.Notify != (Notify{Reminder: true, Assigned: true, Mentioned: true, Routine: true}) {
		t.Fatalf("after a partial patch: %+v %v", sub.Notify, err)
	}
	if err := json.Unmarshal([]byte(`{"reminder":"yes"}`), &p); err == nil {
		t.Fatal("a non-boolean choice was accepted")
	}
	// Reminders can be turned off.
	if err := json.Unmarshal([]byte(`{"reminder":false,"assigned":true,"status":false}`), &p); err != nil {
		t.Fatal(err)
	}
	in = f.input("laptop", false)
	in.Notify = &p
	if sub, _, err := s.Upsert(ctx, "u1", "", in); err != nil || sub.Notify.Reminder || !sub.Notify.Mentioned {
		t.Fatalf("reminders off: %+v %v", sub.Notify, err)
	}
}

// A device that turned reminders off gets none, and the firing is still
// recorded once, as for a user with no device.
func TestRemindersOffSkipsTheDevice(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	off, on := newFakePush(t), newFakePush(t)
	in := off.input("laptop", false)
	in.Notify = PatchOf(Notify{Assigned: true})
	if _, _, err := s.Upsert(ctx, "u1", "", in); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Upsert(ctx, "u1", "", on.input("phone", false)); err != nil {
		t.Fatal(err)
	}
	now := e.clock.UnixMilli()
	e.apply(t, "u1", map[string]map[string]any{"task:t1": {"title": "Call the dentist"}})
	e.reminder(t, "u1", "r1", "t1", now-1000)
	if n, err := s.Tick(ctx); err != nil || n != 1 {
		t.Fatalf("tick = %d, %v", n, err)
	}
	if got := off.received(); len(got) != 0 {
		t.Fatalf("reminders off, pushed %+v", got)
	}
	if got := on.received(); len(got) != 1 || got[0].Type != "reminder" {
		t.Fatalf("reminders on, pushed %+v", got)
	}
	if n, _ := s.Tick(ctx); n != 0 {
		t.Fatalf("recorded again: %d", n)
	}
}

func TestEachCategoryReachesItsDevices(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	all, none := newFakePush(t), newFakePush(t)
	in := all.input("laptop", true)
	in.Notify = PatchOf(Notify{Mentioned: true, Unblocked: true, Page: true, Routine: true})
	if _, _, err := s.Upsert(ctx, "u1", "", in); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Upsert(ctx, "u1", "", none.input("phone", true)); err != nil {
		t.Fatal(err)
	}

	s.Mentioned(ctx, notify.Mentioned{RecipientID: "u1", ActorName: "Ben", TaskID: "t1", TaskTitle: "Book the venue", Excerpt: "secret words"})
	s.Unblocked(ctx, notify.Unblocked{AssigneeID: "u1", ActorName: "Ben", TaskID: "t2", TaskTitle: "Print the menus"})
	s.PageActivity(ctx, notify.PageEvent{Kind: notify.KindPageCompleted, PublisherID: "u1", PageID: "p1", TaskID: "t3", TaskTitle: "Plan", GuestName: "Guest", Completed: true})
	s.RoutineNotice(ctx, notify.RoutineNotice{UserID: "u1", RuleID: "r1", RuleName: "Friday review", RunID: "run1", Text: "Too much waiting"})
	got := all.taskPayloads(t, 4)
	settle(s)
	byType := map[string]TaskPayload{}
	for _, p := range got {
		byType[p.Type] = p
	}
	if m := byType["mentioned"]; m.TaskID != "t1" || m.ActorName != "Ben" || m.Title != "Book the venue" || m.Text != "" {
		t.Fatalf("mention = %+v", m)
	}
	if u := byType["unblocked"]; u.TaskID != "t2" || u.Title != "Print the menus" {
		t.Fatalf("unblocked = %+v", u)
	}
	if p := byType["page"]; p.TaskID != "t3" || p.Completed == nil || !*p.Completed || p.ActorName != "" {
		t.Fatalf("page = %+v", p)
	}
	if r := byType["routine"]; r.RuleID != "r1" || r.RunID != "run1" || r.Title != "Friday review" || r.Text != "Too much waiting" {
		t.Fatalf("routine = %+v", r)
	}
	if len(got) != 4 {
		t.Fatalf("payloads = %+v", got)
	}
	if n := none.taskPayloads(t, 0); len(n) != 0 {
		t.Fatalf("device without the categories got %+v", n)
	}
}

// Without titles, and for an encrypted account even with them, a routine
// notice carries neither the routine's name nor its text.
func TestRoutineNoticeContent(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	plain, titled := newFakePush(t), newFakePush(t)
	for _, d := range []struct {
		f      *fakePushService
		device string
		titles bool
	}{{plain, "phone", false}, {titled, "laptop", true}} {
		in := d.f.input(d.device, d.titles)
		in.Notify = PatchOf(Notify{Routine: true})
		if _, _, err := s.Upsert(ctx, "u1", "", in); err != nil {
			t.Fatal(err)
		}
	}
	n := notify.RoutineNotice{UserID: "u1", RuleID: "r1", RuleName: "Friday review", RunID: "run1", Text: "Too much waiting"}
	s.RoutineNotice(ctx, n)
	if got := plain.taskPayloads(t, 1); len(got) != 1 || got[0].Title != "" || got[0].Text != "" || got[0].RunID != "run1" {
		t.Fatalf("titles off: %+v", got)
	}
	settle(s)
	if _, err := e.db.Exec(`INSERT INTO encryption_keys(user_id,version,kdf,salt,iterations,wrapped_passphrase,wrapped_recovery,created_at,updated_at) VALUES('u1',1,1,'s',1,'p','r',1,1)`); err != nil {
		t.Fatal(err)
	}
	n.RunID = "run2"
	s.RoutineNotice(ctx, n)
	got := titled.taskPayloads(t, 2)
	settle(s)
	if len(got) != 2 || got[1].Title != "" || got[1].Text != "" {
		t.Fatalf("encrypted account: %+v", got)
	}
}

// A guest's replies in a row on one task page push once, without the guest.
func TestPagePushCooldown(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	f := newFakePush(t)
	in := f.input("laptop", true)
	in.Notify = PatchOf(Notify{Page: true})
	if _, _, err := s.Upsert(ctx, "u1", "", in); err != nil {
		t.Fatal(err)
	}
	ev := notify.PageEvent{Kind: notify.KindPageReplied, PublisherID: "u1", PageID: "p1", TaskID: "t1", TaskTitle: "Plan", GuestName: "Guest"}
	for range 3 {
		s.PageActivity(ctx, ev)
	}
	settle(s)
	got := f.taskPayloads(t, 1)
	if len(got) != 1 || got[0].Type != "page" || got[0].Completed != nil || got[0].ActorName != "" {
		t.Fatalf("payloads = %+v", got)
	}
	*e.clock = e.clock.Add(statusCooldown)
	s.PageActivity(ctx, ev)
	settle(s)
	if got := f.taskPayloads(t, 2); len(got) != 2 {
		t.Fatalf("after the cooldown: %+v", got)
	}
}
