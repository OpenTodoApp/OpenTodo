package push

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// OpenSpec change missed-occurrence-reminders: a relative reminder of an open
// repeating task fires again on each later occurrence day, like web repeatFireAt.

func utc(s string) int64 {
	at, err := time.Parse("2006-01-02 15:04", s)
	if err != nil {
		panic(err)
	}
	return at.UnixMilli()
}

func repeatTask(extra map[string]string) opsync.Entity {
	t := opsync.Entity{
		"recurrence": json.RawMessage(`"every day"`), "due": json.RawMessage(`{"date":"2026-12-01","time":"09:00"}`),
		"completed_at": json.RawMessage(`null`), "deleted_at": json.RawMessage(`null`),
	}
	for k, v := range extra {
		t[k] = json.RawMessage(v)
	}
	return t
}

func TestRepeatFireAt(t *testing.T) {
	fire := utc("2026-12-01 09:00")
	cases := []struct {
		name   string
		task   opsync.Entity
		offset int64
		fireAt int64
		now    string
		want   string // "" = none
	}{
		{"each later day at the same time", repeatTask(nil), 0, fire, "2026-12-03 10:00", "2026-12-03 09:00"},
		{"before today's time: yesterday's", repeatTask(nil), 0, fire, "2026-12-03 08:00", "2026-12-02 09:00"},
		{"the due day itself: the stored firing", repeatTask(nil), 0, fire, "2026-12-01 23:00", ""},
		{"a day before fires on the eve", repeatTask(nil), -1440, utc("2026-11-30 09:00"), "2026-12-03 10:00", "2026-12-03 09:00"},
		{"date only: 09:00", repeatTask(map[string]string{"due": `{"date":"2026-12-01"}`}), 0, fire, "2026-12-02 09:30", "2026-12-02 09:00"},
		{"weekly waits for its day", repeatTask(map[string]string{"recurrence": `"every week"`}), 0, fire, "2026-12-07 10:00", ""},
		{"weekly on its day", repeatTask(map[string]string{"recurrence": `"every week"`}), 0, fire, "2026-12-08 10:00", "2026-12-08 09:00"},
		{"completed", repeatTask(map[string]string{"completed_at": "1"}), 0, fire, "2026-12-03 10:00", ""},
		{"after completion", repeatTask(map[string]string{"recurrence": `"every 3 days after completion"`}), 0, fire, "2026-12-03 10:00", ""},
		{"snoozed past it", repeatTask(nil), 0, utc("2026-12-03 09:30"), "2026-12-03 10:00", ""},
	}
	for _, c := range cases {
		at, ok := RepeatFireAt(c.task, c.offset, c.fireAt, utc(c.now), time.UTC)
		switch {
		case c.want == "" && ok:
			t.Errorf("%s: got %s, want none", c.name, time.UnixMilli(at).UTC())
		case c.want != "" && (!ok || at != utc(c.want)):
			t.Errorf("%s: got %s (%v), want %s", c.name, time.UnixMilli(at).UTC(), ok, c.want)
		}
	}
}

func TestSchedulerRepeatsMissedOccurrences(t *testing.T) {
	e := newTestEnv(t)
	f := newFakePush(t)
	ctx := context.Background()
	s := e.service()
	if _, _, err := s.Upsert(ctx, "u1", "", f.input("phone", false)); err != nil {
		t.Fatal(err)
	}
	*e.clock = time.UnixMilli(utc("2026-12-03 10:00"))
	fire := utc("2026-12-01 09:00")
	e.apply(t, "u1", map[string]map[string]any{
		"task:water": {"title": "Water plants", "recurrence": "every day", "due": map[string]string{"date": "2026-12-01", "time": "09:00"}, "completed_at": nil, "deleted_at": nil},
		"task:rent":  {"title": "Rent", "recurrence": "every day", "due": map[string]string{"date": "2026-12-01", "time": "09:00"}, "completed_at": nil, "deleted_at": nil},
		// Delivered for its stored firing on the due day.
		"reminder:r-water": {"task_id": "water", "kind": "relative", "offset_minutes": 0, "fire_at": fire, "delivered_at": fire, "dismissed_at": nil, "deleted_at": nil},
		// An absolute reminder never repeats.
		"reminder:r-rent": {"task_id": "rent", "kind": "absolute", "fire_at": fire, "delivered_at": fire, "dismissed_at": nil, "deleted_at": nil},
	})
	if n, err := s.Tick(ctx); err != nil || n != 1 {
		t.Fatalf("tick recorded %d, %v", n, err)
	}
	if got := f.received(); len(got) != 1 || got[0].ReminderID != "r-water" {
		t.Fatalf("pushed = %+v, want r-water once", got)
	}
	// Delivered for today's firing: not again today.
	if n, err := s.Tick(ctx); err != nil || n != 0 {
		t.Fatalf("second tick recorded %d, %v", n, err)
	}
	next, ok, err := s.NextDue(ctx)
	if err != nil || !ok || next.UnixMilli() != utc("2026-12-04 09:00") {
		t.Fatalf("next due = %s %v %v, want tomorrow 09:00", next.UTC(), ok, err)
	}
	// Completed: no repeat the next day.
	e.apply(t, "u1", map[string]map[string]any{"task:water": {"completed_at": utc("2026-12-03 18:00")}})
	*e.clock = time.UnixMilli(utc("2026-12-04 10:00"))
	if n, err := s.Tick(ctx); err != nil || n != 0 {
		t.Fatalf("tick after completion recorded %d, %v", n, err)
	}
}
