package eventlink

import (
	"context"
	"encoding/json"
	"log/slog"
	"os"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/calfeed"
	"github.com/OpenTodoApp/opentodo/internal/store/storetest"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func task(fields map[string]string) opsync.Entity {
	e := opsync.Entity{"id": json.RawMessage(`"t1"`)}
	for k, v := range fields {
		e[k] = json.RawMessage(v)
	}
	return e
}

func values(ops []opsync.Op) map[string]string {
	out := map[string]string{}
	for _, o := range ops {
		out[o.Field] = string(o.Value)
	}
	return out
}

func TestOpsShift(t *testing.T) {
	cases := []struct {
		name   string
		fields map[string]string
		at     string
		want   map[string]string
	}{
		{"a day later, task without time", map[string]string{"due": `{"date":"2026-12-09"}`, "event_at": `"2026-12-10T14:00"`},
			"2026-12-11T14:00", map[string]string{"due": `{"date":"2026-12-10"}`, "event_at": `"2026-12-11T14:00"`}},
		{"later the same day, task with time", map[string]string{"due": `{"date":"2026-12-10","time":"13:30"}`, "event_at": `"2026-12-10T14:00"`},
			"2026-12-10T16:00", map[string]string{"due": `{"date":"2026-12-10","time":"15:30"}`, "event_at": `"2026-12-10T16:00"`}},
		{"time crosses midnight", map[string]string{"due": `{"date":"2026-12-10","time":"23:00"}`, "event_at": `"2026-12-10T22:00"`},
			"2026-12-11T01:00", map[string]string{"due": `{"date":"2026-12-11","time":"02:00"}`, "event_at": `"2026-12-11T01:00"`}},
		{"time only, same day: date stays", map[string]string{"due": `{"date":"2026-12-09"}`, "event_at": `"2026-12-10T14:00"`},
			"2026-12-10T09:00", map[string]string{"event_at": `"2026-12-10T09:00"`}},
		{"all-day event and dated start", map[string]string{"due": `{"date":"2026-12-08"}`, "start": `"2026-12-06"`, "event_at": `"2026-12-10"`},
			"2026-12-17", map[string]string{"due": `{"date":"2026-12-15"}`, "start": `"2026-12-13"`, "event_at": `"2026-12-17"`}},
		{"zoned due keeps its zone", map[string]string{"due": `{"date":"2026-12-10","time":"09:00","tz":"Europe/Rome"}`, "event_at": `"2026-12-10T10:00"`},
			"2026-12-12T10:00", map[string]string{"due": `{"date":"2026-12-12","time":"09:00","tz":"Europe/Rome"}`, "event_at": `"2026-12-12T10:00"`}},
		{"someday start untouched", map[string]string{"due": `{"date":"2026-12-09"}`, "start": `"someday"`, "event_at": `"2026-12-10"`},
			"2026-12-11", map[string]string{"due": `{"date":"2026-12-10"}`, "event_at": `"2026-12-11"`}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got := values(Ops("s1", task(c.fields), c.at, 1))
			if len(got) != len(c.want) {
				t.Fatalf("ops = %v, want %v", got, c.want)
			}
			for k, v := range c.want {
				if got[k] != v {
					t.Errorf("%s = %s, want %s", k, got[k], v)
				}
			}
		})
	}
}

func TestOpsLeaveAlone(t *testing.T) {
	base := map[string]string{"due": `{"date":"2026-12-09"}`, "event_at": `"2026-12-10"`}
	for name, extra := range map[string]map[string]string{
		"done":        {"completed_at": `5`},
		"deleted":     {"deleted_at": `5`},
		"repeating":   {"recurrence": `"FREQ=WEEKLY"`},
		"no due":      {"due": `null`},
		"no event_at": {"event_at": `null`},
		"aligned":     {"event_at": `"2026-12-11"`},
	} {
		f := map[string]string{}
		for k, v := range base {
			f[k] = v
		}
		for k, v := range extra {
			f[k] = v
		}
		if ops := Ops("s1", task(f), "2026-12-11", 1); len(ops) != 0 {
			t.Errorf("%s: ops = %v, want none", name, values(ops))
		}
	}
}

func TestOpsIdempotentIDs(t *testing.T) {
	f := map[string]string{"due": `{"date":"2026-12-09"}`, "event_at": `"2026-12-10"`}
	a, b := Ops("s1", task(f), "2026-12-11", 1), Ops("s1", task(f), "2026-12-11", 2)
	for i := range a {
		if a[i].ID != b[i].ID || a[i].Device != "event:s1" {
			t.Fatalf("ids %s / %s, device %s", a[i].ID, b[i].ID, a[i].Device)
		}
	}
}

// TestFollowThroughStore: storing a calendar whose linked event moved moves the task.
func TestFollowThroughStore(t *testing.T) {
	ctx := context.Background()
	db, err := storetest.OpenDir(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if _, err := db.Exec(`INSERT INTO users(id,email,name,password_hash,role,created_at) VALUES('u1','u1@example.org','U','x','owner',1)`); err != nil {
		t.Fatal(err)
	}
	svc := opsync.NewService(db)
	feeds := calfeed.NewStore(db)
	feeds.Changed = (&Follower{Sync: svc, Feeds: calfeed.NewStore(db), Log: slog.New(slog.NewTextHandler(os.Stderr, nil))}).Run
	sub, err := feeds.Create(ctx, "u1", "https://calendar.example.org/a.ics", "Work", "", "")
	if err != nil {
		t.Fatal(err)
	}
	at := func(day, clock string) calfeed.Point {
		tm, _ := time.Parse("2006-01-02T15:04", day+"T"+clock)
		return calfeed.Point{T: tm}
	}
	store := func(day string, inst string) {
		o := calfeed.Occurrence{UID: "meeting@x", Instance: inst, Summary: "Meeting", Start: at(day, "14:00"), End: at(day, "15:00")}
		if err := feeds.Success(ctx, sub.ID, &calfeed.Result{Replaced: true, Occurrences: []calfeed.Occurrence{o}}); err != nil {
			t.Fatal(err)
		}
	}
	store("2026-12-10", "20261210T140000")
	link := calfeed.LinkID(sub.ID, "meeting@x", "whatever", false)
	op := func(id, field, value string) opsync.Op {
		return opsync.Op{ID: id, Entity: "task", EntityID: "t1", Field: field, Value: json.RawMessage(value), TS: 100, Device: "d1"}
	}
	if _, err := svc.Apply(ctx, "u1", []opsync.Op{op("o1", "title", `"Prepare the slides"`), op("o2", "created_at", `1`),
		op("o3", "due", `{"date":"2026-12-09"}`), op("o4", "event_link", `"`+link+`"`), op("o5", "event_at", `"2026-12-10T14:00"`)}); err != nil {
		t.Fatal(err)
	}
	// The single event moves: its instance (its start) changes, its link does not.
	store("2026-12-11", "20261211T140000")
	got, err := svc.Get(ctx, "u1", "task", "t1")
	if err != nil {
		t.Fatal(err)
	}
	if string(got["due"]) != `{"date":"2026-12-10"}` || string(got["event_at"]) != `"2026-12-11T14:00"` {
		t.Fatalf("after the move: due %s, event_at %s", got["due"], got["event_at"])
	}
	// The same events again write nothing; an event that is gone moves nothing.
	store("2026-12-11", "20261211T140000")
	if err := feeds.Success(ctx, sub.ID, &calfeed.Result{Replaced: true}); err != nil {
		t.Fatal(err)
	}
	got, _ = svc.Get(ctx, "u1", "task", "t1")
	if string(got["due"]) != `{"date":"2026-12-10"}` {
		t.Fatalf("after the event left: due %s", got["due"])
	}
}

func TestLinkIDSeries(t *testing.T) {
	if calfeed.LinkID("s", "u", "20261210", false) != calfeed.LinkID("s", "u", "20261211", false) {
		t.Error("a single event's link changes with its start")
	}
	if calfeed.LinkID("s", "u", "20261210", true) == calfeed.LinkID("s", "u", "20261217", true) {
		t.Error("two occurrences of a series share a link")
	}
}
