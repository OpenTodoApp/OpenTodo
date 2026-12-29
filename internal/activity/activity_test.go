package activity

import (
	"bytes"
	"encoding/json"
	"os"
	"reflect"
	"strings"
	"testing"
)

type fixtureCase struct {
	Name   string            `json:"name"`
	Ops    []json.RawMessage `json:"ops"`
	Events json.RawMessage   `json:"events,omitempty"`
}

type fixture struct {
	About string        `json:"about"`
	Cases []fixtureCase `json:"cases"`
	// Titles pins TitleThen (activity-title-then D2); the update path keeps it as is.
	Titles json.RawMessage `json:"titles"`
}

// titleCase is one case of the fixture's titles list: a task's title ops, in
// any order, and the title each event should get ("" for unknown).
type titleCase struct {
	Name   string    `json:"name"`
	Ops    []TitleOp `json:"ops"`
	Checks []struct {
		Event Event   `json:"event"`
		Want  *string `json:"want"`
	} `json:"checks"`
}

const fixturePath = "testdata/activity_fixture.json"

// TestActivityFixture derives every case of the shared fixture and compares the
// events with the expected ones; web/src/lib/activity.test.ts runs the same file.
// OPENTODO_UPDATE_FIXTURE=1 rewrites the expected events from this implementation
// (review the diff: the fixture is the contract between server and client).
func TestActivityFixture(t *testing.T) {
	raw, err := os.ReadFile(fixturePath)
	if err != nil {
		t.Fatal(err)
	}
	var fx fixture
	if err := json.Unmarshal(raw, &fx); err != nil {
		t.Fatal(err)
	}
	update := os.Getenv("OPENTODO_UPDATE_FIXTURE") == "1"
	for i, c := range fx.Cases {
		var ops []Op
		for _, o := range c.Ops {
			var op Op
			if err := json.Unmarshal(o, &op); err != nil {
				t.Fatalf("%s: %v", c.Name, err)
			}
			ops = append(ops, op)
		}
		got, _ := json.Marshal(Derive(ops, nil))
		if update {
			fx.Cases[i].Events = got
			continue
		}
		var want, have any
		if err := json.Unmarshal(c.Events, &want); err != nil {
			t.Fatalf("%s: expected events: %v", c.Name, err)
		}
		_ = json.Unmarshal(got, &have)
		if !reflect.DeepEqual(want, have) {
			t.Errorf("%s:\n got %s\nwant %s", c.Name, got, c.Events)
		}
	}
	if update {
		if err := os.WriteFile(fixturePath, formatFixture(t, fx), 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

// formatFixture keeps one op per line so the fixture stays reviewable.
func formatFixture(t *testing.T, fx fixture) []byte {
	var b bytes.Buffer
	about, _ := json.Marshal(fx.About)
	b.WriteString("{\n  \"about\": " + string(about) + ",\n  \"cases\": [\n")
	for i, c := range fx.Cases {
		name, _ := json.Marshal(c.Name)
		b.WriteString("    {\n      \"name\": " + string(name) + ",\n      \"ops\": [\n")
		for j, o := range c.Ops {
			var buf bytes.Buffer
			if err := json.Compact(&buf, o); err != nil {
				t.Fatal(err)
			}
			b.WriteString("        " + buf.String())
			if j < len(c.Ops)-1 {
				b.WriteString(",")
			}
			b.WriteString("\n")
		}
		var ev bytes.Buffer
		if err := json.Indent(&ev, c.Events, "      ", "  "); err != nil {
			t.Fatal(err)
		}
		b.WriteString("      ],\n      \"events\": " + ev.String() + "\n    }")
		if i < len(fx.Cases)-1 {
			b.WriteString(",")
		}
		b.WriteString("\n")
	}
	b.WriteString("  ]")
	if len(fx.Titles) > 0 {
		var titles bytes.Buffer
		if err := json.Indent(&titles, fx.Titles, "  ", "  "); err != nil {
			t.Fatal(err)
		}
		b.WriteString(",\n  \"titles\": " + titles.String())
	}
	b.WriteString("\n}\n")
	return b.Bytes()
}

// TestTitleFixture runs the fixture's titles cases through TitleThen;
// web/src/lib/activity.test.ts runs the same cases through titleThen.
func TestTitleFixture(t *testing.T) {
	raw, err := os.ReadFile(fixturePath)
	if err != nil {
		t.Fatal(err)
	}
	var fx struct {
		Titles []titleCase `json:"titles"`
	}
	if err := json.Unmarshal(raw, &fx); err != nil {
		t.Fatal(err)
	}
	if len(fx.Titles) < 8 {
		t.Fatalf("titles cases = %d", len(fx.Titles))
	}
	for _, c := range fx.Titles {
		ops := append([]TitleOp(nil), c.Ops...)
		SortTitleOps(ops)
		for i, ch := range c.Checks {
			want := ""
			if ch.Want != nil {
				want = *ch.Want
			}
			if got := TitleThen(ch.Event, ops); got != want {
				t.Errorf("%s, check %d: got %q, want %q", c.Name, i, got, want)
			}
		}
	}
}

func TestPriorValuesAndNewest(t *testing.T) {
	ops := []Op{{ID: "x", Actor: "a", Entity: "task", EntityID: "t", Field: "due", Value: json.RawMessage(`{"date":"2026-10-12"}`), TS: 10, Device: "d"}}
	evs := Derive(ops, map[string]json.RawMessage{Key("task", "t", "due"): json.RawMessage(`{"date":"2026-10-01"}`)})
	if len(evs) != 1 || evs[0].Kind != KindRescheduled || string(evs[0].Changes[0].From) != `{"date":"2026-10-01"}` {
		t.Fatalf("events = %+v", evs)
	}
	list := []Event{{ID: "a", TS: 1}, {ID: "c", TS: 2}, {ID: "b", TS: 2}}
	Newest(list)
	var ids []string
	for _, e := range list {
		ids = append(ids, e.ID)
	}
	if strings.Join(ids, ",") != "c,b,a" {
		t.Fatalf("newest = %v", ids)
	}
}

func TestPage(t *testing.T) {
	var list []Event
	for i := range 5 {
		list = append(list, Event{ID: string(rune('a' + i)), TS: int64(10 - i/2)})
	}
	Newest(list)
	seen := map[string]bool{}
	cursor := ""
	for pages := 0; ; pages++ {
		page, next, err := Page(list, cursor, 2)
		if err != nil {
			t.Fatal(err)
		}
		for _, e := range page {
			if seen[e.ID] {
				t.Fatalf("overlap at %s", e.ID)
			}
			seen[e.ID] = true
		}
		if next == "" {
			break
		}
		cursor = next
		if pages > 5 {
			t.Fatal("no progress")
		}
	}
	if len(seen) != 5 {
		t.Fatalf("saw %d events", len(seen))
	}
	if _, _, err := Page(list, "garbage", 2); err == nil {
		t.Fatal("bad cursor accepted")
	}
}

// TestFocusPrefsDeriveNoEvent (focus-mode D5): the focus preferences are settings
// on user_prefs; changing them is never an activity event.
func TestFocusPrefsDeriveNoEvent(t *testing.T) {
	var ops []Op
	for i, f := range []string{"focus_mode", "focus_auto_start", "focus_sound", "focus_work_minutes", "focus_short_break_minutes", "focus_long_break_minutes", "focus_long_break_every", "focus_break_after_minutes"} {
		ops = append(ops, Op{ID: f, Actor: "a", Entity: "user_prefs", EntityID: "me", Field: f, Value: json.RawMessage(`1`), TS: int64(i + 1), Device: "d"})
	}
	if evs := Derive(ops, nil); len(evs) != 0 {
		t.Fatalf("focus preferences derived events: %+v", evs)
	}
}
