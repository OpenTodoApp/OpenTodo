package push

import (
	"context"
	"slices"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/channels"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/notify"
)

// push-categories: device push uses the delivery channels' event names, each
// device turns categories on and off, and every payload names its category.

func TestCategoriesAreTheChannelEvents(t *testing.T) {
	if !slices.Equal(Categories, channels.Events) {
		t.Fatalf("push categories %v, channel events %v", Categories, channels.Events)
	}
}

func TestNewDeviceTakesRemindersOnly(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	f := newFakePush(t)
	sub, _, err := s.Upsert(ctx, "u1", "", f.input("laptop", false))
	if err != nil || sub.Notify != DefaultNotify || !sub.Notify.Reminder {
		t.Fatalf("new subscription = %+v, %v", sub, err)
	}
	// A category left out keeps its value; one named changes.
	in := f.input("laptop", false)
	in.Notify = NotifyOn(CategoryMentioned)
	sub, _, err = s.Upsert(ctx, "u1", "", in)
	if err != nil || sub.Notify != (Notify{Reminder: true, Mentioned: true}) {
		t.Fatalf("after mentioned on = %+v, %v", sub.Notify, err)
	}
	in.Notify = &NotifyInput{Reminder: new(bool)}
	sub, _, err = s.Upsert(ctx, "u1", "", in)
	if err != nil || sub.Notify != (Notify{Mentioned: true}) {
		t.Fatalf("after reminders off = %+v, %v", sub.Notify, err)
	}
	// A client that sends no notify keeps every choice.
	in.Notify = nil
	sub, _, err = s.Upsert(ctx, "u1", "", in)
	if err != nil || sub.Notify != (Notify{Mentioned: true}) {
		t.Fatalf("without notify = %+v, %v", sub.Notify, err)
	}
}

func TestReminderSkipsDeviceWithRemindersOff(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	on, off := newFakePush(t), newFakePush(t)
	if _, _, err := s.Upsert(ctx, "u1", "", on.input("phone", false)); err != nil {
		t.Fatal(err)
	}
	in := off.input("laptop", false)
	in.Notify = &NotifyInput{Reminder: new(bool)}
	if _, _, err := s.Upsert(ctx, "u1", "", in); err != nil {
		t.Fatal(err)
	}
	e.apply(t, "u1", map[string]map[string]any{"task:t1": {"title": "Call the dentist"}})
	e.reminder(t, "u1", "r1", "t1", e.clock.UnixMilli()-1)
	if n, err := s.Tick(ctx); err != nil || n != 1 {
		t.Fatalf("tick = %d, %v", n, err)
	}
	got := on.received()
	if len(got) != 1 || got[0].Category != CategoryReminder || len(off.received()) != 0 {
		t.Fatalf("pushed %+v to the device with Reminders on, %d to the one with them off", got, len(off.received()))
	}
}

func TestEveryCategoryReachesOnlyItsDevices(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	devices := map[string]*fakePushService{}
	for _, c := range Categories[1:] {
		f := newFakePush(t)
		in := f.input(c, true)
		in.Notify = NotifyOn(c)
		if _, _, err := s.Upsert(ctx, "u1", "", in); err != nil {
			t.Fatal(err)
		}
		devices[c] = f
	}
	s.Assigned(ctx, notify.Assigned{AssigneeID: "u1", ActorName: "Ben", TaskID: "t1", TaskTitle: "Book the venue"})
	s.Mentioned(ctx, notify.Mentioned{RecipientID: "u1", ActorName: "Ben", TaskID: "t1", TaskTitle: "Book the venue", Excerpt: "secret plan"})
	s.Unblocked(ctx, notify.Unblocked{AssigneeID: "u1", ActorName: "Ben", TaskID: "t1", TaskTitle: "Book the venue"})
	s.StatusChanged(ctx, notify.StatusChanged{AssigneeID: "u1", ActorName: "Ben", TaskID: "t1", TaskTitle: "Book the venue", Completed: true})
	s.PageActivity(ctx, notify.PageEvent{Kind: notify.KindPageReplied, PublisherID: "u1", TaskID: "t1", TaskTitle: "Book the venue", GuestName: "Kim"})
	s.RoutineNotice(ctx, notify.RoutineNotice{UserID: "u1", RuleID: "rule-1", RuleName: "Morning", Text: "Three tasks today"})
	settle(s)
	for c, f := range devices {
		got := f.taskPayloads(t, 1)
		if len(got) != 1 || got[0].Category != c || got[0].Type != c {
			t.Fatalf("%s device got %+v", c, got)
		}
	}
	if p := devices[CategoryMentioned].taskPayloads(t, 1)[0]; p.Title != "Book the venue" || p.Text != "" || p.ActorName != "Ben" {
		t.Fatalf("mention = %+v (the excerpt never travels)", p)
	}
	if p := devices[CategoryPage].taskPayloads(t, 1)[0]; p.ActorName != "Kim" || p.Completed != nil {
		t.Fatalf("page reply = %+v", p)
	}
	if p := devices[CategoryRoutine].taskPayloads(t, 1)[0]; p.RuleID != "rule-1" || p.Title != "Morning" || p.Text != "Three tasks today" || p.TaskID != "" {
		t.Fatalf("routine = %+v", p)
	}
	f := devices[CategoryMentioned]
	f.mu.Lock()
	raw := f.raws[0]
	f.mu.Unlock()
	if strings.Contains(raw, "secret plan") {
		t.Fatalf("mention payload carries the excerpt: %s", raw)
	}
}

func TestNewCategoriesFollowTitlesAndEncryption(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	plain, titles := newFakePush(t), newFakePush(t)
	for _, d := range []struct {
		f       *fakePushService
		name    string
		include bool
	}{{plain, "phone", false}, {titles, "laptop", true}} {
		in := d.f.input(d.name, d.include)
		in.Notify = NotifyOn(CategoryRoutine, CategoryPage)
		if _, _, err := s.Upsert(ctx, "u1", "", in); err != nil {
			t.Fatal(err)
		}
	}
	s.RoutineNotice(ctx, notify.RoutineNotice{UserID: "u1", RuleID: "rule-1", RuleName: "Morning", Text: "Three tasks today"})
	settle(s)
	if p := plain.taskPayloads(t, 1)[0]; p.Title != "" || p.Text != "" {
		t.Fatalf("titles off: %+v", p)
	}
	// Encrypted: no title, no text, no guest name, even with titles on.
	s.RoutineNotice(ctx, notify.RoutineNotice{UserID: "u1", RuleID: "rule-2", RuleName: e2ee.Prefix + "abc", Text: e2ee.Prefix + "def"})
	s.PageActivity(ctx, notify.PageEvent{Kind: notify.KindPageCompleted, PublisherID: "u1", TaskID: "t1", TaskTitle: "x", GuestName: "Kim", Completed: true, Encrypted: true})
	settle(s)
	got := titles.taskPayloads(t, 3)
	if len(got) != 3 {
		t.Fatalf("titles device got %+v", got)
	}
	for _, p := range got[1:] {
		if p.Title != "" || p.Text != "" || p.ActorName != "" {
			t.Fatalf("encrypted content left the server: %+v", p)
		}
	}
}
