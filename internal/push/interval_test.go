package push

import (
	"context"
	"testing"
	"time"
)

// OpenSpec change repeating-reminders: a time reminder with repeat_minutes fires
// again every that many minutes while its task is open, like web intervalFireAt.

func TestIntervalFireAt(t *testing.T) {
	fire := utc("2026-12-01 09:00")
	once := repeatTask(map[string]string{"recurrence": "null"})
	cases := []struct {
		name  string
		task  map[string]string
		kind  string
		every int64
		now   string
		want  string // "" = none
	}{
		{"the stored firing itself", nil, "absolute", 60, "2026-12-01 09:59", ""},
		{"one interval later", nil, "absolute", 60, "2026-12-01 10:00", "2026-12-01 10:00"},
		{"the latest interval", nil, "absolute", 60, "2026-12-01 12:30", "2026-12-01 12:00"},
		{"quarter hours", nil, "relative", 15, "2026-12-01 09:40", "2026-12-01 09:30"},
		{"completed", map[string]string{"completed_at": "1"}, "absolute", 60, "2026-12-01 12:30", ""},
		{"deleted", map[string]string{"deleted_at": "1"}, "absolute", 60, "2026-12-01 12:30", ""},
		{"no interval", nil, "absolute", 0, "2026-12-01 12:30", ""},
		{"too short", nil, "absolute", 5, "2026-12-01 12:30", ""},
		{"location kind", nil, "arrive", 60, "2026-12-01 12:30", ""},
		{"absolute on a repeating task", map[string]string{"recurrence": `"every day"`}, "absolute", 60, "2026-12-01 12:30", ""},
		{"relative on a repeating task", map[string]string{"recurrence": `"every day"`}, "relative", 60, "2026-12-01 12:30", "2026-12-01 12:00"},
	}
	for _, c := range cases {
		task := repeatTask(map[string]string{"recurrence": "null"})
		for k, v := range c.task {
			task[k] = []byte(v)
		}
		at, ok := IntervalFireAt(task, c.kind, c.every, fire, utc(c.now))
		switch {
		case c.want == "" && ok:
			t.Errorf("%s: got %s, want none", c.name, time.UnixMilli(at).UTC())
		case c.want != "" && (!ok || at != utc(c.want)):
			t.Errorf("%s: got %s (%v), want %s", c.name, time.UnixMilli(at).UTC(), ok, c.want)
		}
	}
	if at, ok := nextIntervalAt(once, "absolute", 60, fire, utc("2026-12-01 10:00")); !ok || at != utc("2026-12-01 11:00") {
		t.Errorf("next = %s %v, want 11:00", time.UnixMilli(at).UTC(), ok)
	}
	if _, ok := nextIntervalAt(once, "absolute", 60, fire, utc("2026-12-01 08:00")); ok {
		t.Error("next before the stored firing: want none (dueQuery owns it)")
	}
}

func TestSchedulerRepeatsEveryInterval(t *testing.T) {
	e := newTestEnv(t)
	f := newFakePush(t)
	ctx := context.Background()
	s := e.service()
	if _, _, err := s.Upsert(ctx, "u1", "", f.input("phone", false)); err != nil {
		t.Fatal(err)
	}
	fire := utc("2026-12-01 09:00")
	*e.clock = time.UnixMilli(fire)
	e.apply(t, "u1", map[string]map[string]any{
		"task:call":        {"title": "Call the bank", "completed_at": nil, "deleted_at": nil},
		"task:plain":       {"title": "Plain", "completed_at": nil, "deleted_at": nil},
		"reminder:r-call":  {"task_id": "call", "kind": "absolute", "fire_at": fire, "delivered_at": nil, "dismissed_at": nil, "deleted_at": nil, "repeat_minutes": 60},
		"reminder:r-plain": {"task_id": "plain", "kind": "absolute", "fire_at": fire, "delivered_at": nil, "dismissed_at": nil, "deleted_at": nil},
	})
	if n, err := s.Tick(ctx); err != nil || n != 2 {
		t.Fatalf("first tick recorded %d, %v", n, err)
	}
	next, ok, err := s.NextDue(ctx)
	if err != nil || !ok || next.UnixMilli() != utc("2026-12-01 10:00") {
		t.Fatalf("next due = %s %v %v, want 10:00", next.UTC(), ok, err)
	}
	*e.clock = time.UnixMilli(utc("2026-12-01 10:05"))
	if n, err := s.Tick(ctx); err != nil || n != 1 {
		t.Fatalf("tick at 10:05 recorded %d, %v", n, err)
	}
	if got := f.received(); len(got) != 3 || got[2].ReminderID != "r-call" {
		t.Fatalf("pushed = %+v, want r-call again", got)
	}
	if n, err := s.Tick(ctx); err != nil || n != 0 {
		t.Fatalf("same interval again: recorded %d, %v", n, err)
	}
	// Dismissed at 11:10: answers 11:00 only, 12:00 still fires.
	*e.clock = time.UnixMilli(utc("2026-12-01 11:10"))
	e.apply(t, "u1", map[string]map[string]any{"reminder:r-call": {"dismissed_at": utc("2026-12-01 11:10")}})
	if n, err := s.Tick(ctx); err != nil || n != 0 {
		t.Fatalf("dismissed interval recorded %d, %v", n, err)
	}
	*e.clock = time.UnixMilli(utc("2026-12-01 12:00"))
	if n, err := s.Tick(ctx); err != nil || n != 1 {
		t.Fatalf("tick at 12:00 recorded %d, %v", n, err)
	}
	// Completed: no further firing, nothing pending.
	e.apply(t, "u1", map[string]map[string]any{"task:call": {"completed_at": utc("2026-12-01 12:10")}})
	*e.clock = time.UnixMilli(utc("2026-12-01 15:00"))
	if n, err := s.Tick(ctx); err != nil || n != 0 {
		t.Fatalf("tick after completion recorded %d, %v", n, err)
	}
	if _, ok, err := s.NextDue(ctx); err != nil || ok {
		t.Fatalf("next due after completion: %v %v, want none", ok, err)
	}
}
