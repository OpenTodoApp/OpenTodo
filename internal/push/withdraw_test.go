package push

import (
	"context"
	"encoding/json"
	"testing"
	"time"
)

// withdraw-reminder-pushes 1.2: completing a task pushes a withdrawal to the
// devices that were pushed one of its reminders, and to nobody else.

func (f *fakePushService) withdrawals(t *testing.T) []WithdrawPayload {
	t.Helper()
	f.mu.Lock()
	defer f.mu.Unlock()
	var out []WithdrawPayload
	for _, r := range f.raws {
		var p WithdrawPayload
		if err := json.Unmarshal([]byte(r), &p); err != nil {
			t.Fatalf("payload %q: %v", r, err)
		}
		if p.Type == "withdraw" {
			out = append(out, p)
		}
	}
	return out
}

func TestCompletionWithdrawsDeliveredReminders(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	e.sync.AddSink(s)
	phone, off := newFakePush(t), newFakePush(t)
	if _, _, err := s.Upsert(ctx, "u1", "", phone.input("phone", false)); err != nil {
		t.Fatal(err)
	}
	in := off.input("laptop", false)
	in.Notify = PatchOf(Notify{Assigned: true})
	if _, _, err := s.Upsert(ctx, "u1", "", in); err != nil {
		t.Fatal(err)
	}
	now := e.clock.UnixMilli()
	e.apply(t, "u1", map[string]map[string]any{
		"task:t1": {"title": "Call the dentist", "completed_at": nil, "created_at": now - 3_600_000},
		"task:t2": {"title": "Water the plants", "completed_at": nil, "created_at": now - 3_600_000},
	})
	e.reminder(t, "u1", "r1", "t1", now-60_000)
	e.reminder(t, "u1", "r2", "t2", now+3_600_000)
	if _, err := s.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if got := len(phone.received()); got != 1 {
		t.Fatalf("reminder pushes = %d, want 1", got)
	}

	// t2's reminder has not fired: nothing to withdraw.
	*e.clock = e.clock.Add(time.Minute)
	e.apply(t, "u1", map[string]map[string]any{"task:t2": {"completed_at": e.clock.UnixMilli()}})
	settle(s)
	if got := phone.withdrawals(t); len(got) != 0 {
		t.Fatalf("withdrawn without a delivered reminder: %+v", got)
	}

	// t1's reminder was pushed: the device that takes reminders is told.
	e.apply(t, "u1", map[string]map[string]any{"task:t1": {"completed_at": e.clock.UnixMilli()}})
	settle(s)
	got := phone.withdrawals(t)
	if len(got) != 1 || got[0].TaskID != "t1" || got[0].SeriesID != "" {
		t.Fatalf("withdrawals = %+v", got)
	}
	if n := len(off.raws); n != 0 {
		t.Fatalf("device without reminders got %d pushes", n)
	}
}

func TestCompletedOccurrenceWithdrawsSeriesReminders(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	e.sync.AddSink(s)
	phone := newFakePush(t)
	if _, _, err := s.Upsert(ctx, "u1", "", phone.input("phone", false)); err != nil {
		t.Fatal(err)
	}
	now := e.clock.UnixMilli()
	e.apply(t, "u1", map[string]map[string]any{"task:s1": {"title": "Stretch", "completed_at": nil, "created_at": now - 3_600_000}})
	// The completing batch re-armed the series reminder for the next day.
	e.reminder(t, "u1", "r1", "s1", now+86_400_000)
	e.apply(t, "u1", map[string]map[string]any{"task:o1": {"title": "Stretch", "series_id": "s1", "completed_at": now, "created_at": now}})
	settle(s)
	got := phone.withdrawals(t)
	if len(got) != 1 || got[0].TaskID != "o1" || got[0].SeriesID != "s1" {
		t.Fatalf("withdrawals = %+v", got)
	}
}

func TestWithdrawSkipsSafari(t *testing.T) {
	for in, want := range map[string]bool{
		"https://web.push.apple.com/QGuQyavXutnMH":  true,
		"https://fcm.googleapis.com/fcm/send/x":     false,
		"https://updates.push.services.mozilla.com": false,
		"::": false,
	} {
		if got := silentRefused(in); got != want {
			t.Errorf("silentRefused(%q) = %v, want %v", in, got, want)
		}
	}
}

// #3427: a reminder snoozed or dismissed on one device closes its notification
// on the other devices; one never pushed sends nothing.
func TestSnoozedOrDismissedReminderIsWithdrawn(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	e.sync.AddSink(s)
	phone := newFakePush(t)
	if _, _, err := s.Upsert(ctx, "u1", "", phone.input("phone", false)); err != nil {
		t.Fatal(err)
	}
	now := e.clock.UnixMilli()
	e.apply(t, "u1", map[string]map[string]any{
		"task:t1": {"title": "Call the dentist", "completed_at": nil, "created_at": now - 3_600_000},
		"task:t2": {"title": "Water the plants", "completed_at": nil, "created_at": now - 3_600_000},
		"task:t3": {"title": "Pay rent", "completed_at": nil, "created_at": now - 3_600_000},
	})
	e.reminder(t, "u1", "r1", "t1", now-60_000)
	e.reminder(t, "u1", "r2", "t2", now-60_000)
	e.reminder(t, "u1", "r3", "t3", now+3_600_000)
	if _, err := s.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	*e.clock = e.clock.Add(time.Minute)
	later := e.clock.UnixMilli()

	// Not pushed yet: dismissing it withdraws nothing.
	e.apply(t, "u1", map[string]map[string]any{"reminder:r3": {"dismissed_at": later}})
	settle(s)
	if got := phone.withdrawals(t); len(got) != 0 {
		t.Fatalf("withdrawn without a push: %+v", got)
	}

	// Dismissed after its push.
	e.apply(t, "u1", map[string]map[string]any{"reminder:r1": {"dismissed_at": later}})
	settle(s)
	if got := phone.withdrawals(t); len(got) != 1 || got[0].TaskID != "t1" {
		t.Fatalf("withdrawals after dismiss = %+v", got)
	}

	// Snoozed after its push: the snooze re-arms it.
	e.apply(t, "u1", map[string]map[string]any{"reminder:r2": {"fire_at": later + 600_000, "delivered_at": nil}})
	settle(s)
	if got := phone.withdrawals(t); len(got) != 2 || got[1].TaskID != "t2" {
		t.Fatalf("withdrawals after snooze = %+v", got)
	}
}
