package push

import (
	"context"
	"testing"
	"time"
)

// A kept subtask (keep-open-subtasks D5: open under a completed ancestor) fires
// no reminder while its parent is completed; nothing is recorded, so once the
// parent is reopened the reminder goes out.
func TestKeptSubtaskReminderWaits(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	var got []string
	s.SetReminderHook(func(_ context.Context, r DueReminder) { got = append(got, r.ID) })
	*e.clock = time.Date(2026, 11, 26, 9, 0, 0, 0, time.UTC)
	e.apply(t, "u1", map[string]map[string]any{
		"task:trip":  {"title": "Plan trip", "completed_at": e.clock.UnixMilli() - 1000},
		"task:hotel": {"title": "Book hotel", "parent_id": "trip"},
		"task:deep":  {"title": "Compare prices", "parent_id": "hotel"},
	})
	e.reminder(t, "u1", "r1", "hotel", e.clock.UnixMilli()-1)
	e.reminder(t, "u1", "r2", "deep", e.clock.UnixMilli()-1)
	if _, err := s.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if len(got) != 0 {
		t.Fatalf("kept reminders handed over: %v", got)
	}
	*e.clock = e.clock.Add(time.Minute)
	e.apply(t, "u1", map[string]map[string]any{"task:trip": {"completed_at": nil}})
	if _, err := s.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 {
		t.Fatalf("after the parent reopened: %v", got)
	}
}

// subtask-reminders-follow-parent D5: a subtask under a task in the Trash (an
// assistant trashes one task, not its subtasks) fires no reminder; nothing is
// recorded, so a restore lets it go out.
func TestReminderUnderTrashedTaskWaits(t *testing.T) {
	e := newTestEnv(t)
	ctx := context.Background()
	s := e.service()
	var got []string
	s.SetReminderHook(func(_ context.Context, r DueReminder) { got = append(got, r.ID) })
	*e.clock = time.Date(2026, 11, 26, 9, 0, 0, 0, time.UTC)
	e.apply(t, "u1", map[string]map[string]any{
		"task:trip":  {"title": "Plan trip", "due": map[string]any{"date": "2026-11-26"}, "deleted_at": e.clock.UnixMilli() - 1000},
		"task:hotel": {"title": "Book hotel", "parent_id": "trip"},
	})
	e.reminder(t, "u1", "r1", "hotel", e.clock.UnixMilli()-1)
	if _, err := s.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if len(got) != 0 {
		t.Fatalf("reminder under a trashed task handed over: %v", got)
	}
	*e.clock = e.clock.Add(time.Minute)
	e.apply(t, "u1", map[string]map[string]any{"task:trip": {"deleted_at": nil}})
	if _, err := s.Tick(ctx); err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 {
		t.Fatalf("after the restore: %v", got)
	}
}
