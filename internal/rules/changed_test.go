package rules

import (
	"slices"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// TestTaskChangedTrigger (task-changed-trigger, #3094): a task.changed rule
// fires once per edit that changes one of its fields, never for a new task or
// for other fields, and never for its own change.
func TestTaskChangedTrigger(t *testing.T) {
	h := newHarness(t)
	h.write("alice", "laptop", "label", "review", map[string]any{"name": "review", "created_at": 1, "deleted_at": nil})
	h.write("alice", "laptop", "project", "work", map[string]any{"name": "Work", "created_at": 1, "deleted_at": nil})
	h.rule("alice", "reviewed", "Reviewed", `{"kind":"task.changed","fields":["due","project"]}`, `{"labels":{"any":["review"]}}`, `{"remove_labels":["review"]}`)
	// Its own change is to a field it watches: it must not fire itself again.
	h.rule("alice", "urgent", "Urgent", `{"kind":"task.changed","fields":["priority"]}`, "", `{"priority":1}`)

	// A new task with a date and a project fires nothing.
	h.task("alice", "t1", map[string]any{"labels": []string{"review"}, "due": map[string]string{"date": "2026-10-22"}, "project_id": "work"})
	h.e.Drain(h.ctx)
	if n := len(h.runs("reviewed")) + len(h.runs("urgent")); n != 0 {
		t.Fatalf("a new task fired %d runs", n)
	}

	// Another field fires nothing.
	h.write("alice", "phone", "task", "t1", map[string]any{"title": "renamed", "deadline": "2026-11-01"})
	h.e.Drain(h.ctx)
	if n := len(h.runs("reviewed")); n != 0 {
		t.Fatalf("title and deadline fired %d runs", n)
	}

	// Both watched fields in one edit: one run, and the label goes.
	h.write("alice", "phone", "task", "t1", map[string]any{"due": map[string]string{"date": "2026-10-23"}, "project_id": nil})
	h.e.Drain(h.ctx)
	if n := len(h.runs("reviewed")); n != 1 {
		t.Fatalf("date and project in one edit: %d runs, want 1", n)
	}
	if labels := listOf(h.get("alice", "t1")["labels"]); slices.Contains(labels, "review") {
		t.Fatalf("labels = %v, want review removed", labels)
	}

	// The priority rule runs once: its own write does not trigger it again.
	h.write("alice", "phone", "task", "t1", map[string]any{"priority": 3})
	h.e.Drain(h.ctx)
	h.e.Drain(h.ctx)
	if n := len(h.runs("urgent")); n != 1 {
		t.Fatalf("priority rule ran %d times, want 1", n)
	}
	if p := string(h.get("alice", "t1")["priority"]); p != "1" {
		t.Fatalf("priority = %s, want 1", p)
	}
}

// TestDeriveTaskChanged names the changed trigger fields of an edit once each.
func TestDeriveTaskChanged(t *testing.T) {
	raw := func(s string) []byte { return []byte(s) }
	fields := func(evs []Event) []string {
		for _, e := range evs {
			if e.Kind == "task.changed" {
				return e.Fields
			}
		}
		return nil
	}
	c := opsync.Change{Entity: "task", EntityID: "t", Fields: map[string]opsync.FieldChange{
		"start":      {From: raw(`null`), To: raw(`"2026-10-22"`)},
		"start_time": {From: raw(`null`), To: raw(`"09:00"`)},
		"section_id": {From: raw(`"s1"`), To: raw(`"s2"`)},
		"title":      {From: raw(`"a"`), To: raw(`"b"`)},
	}}
	if got := fields(Derive(c)); !slices.Equal(got, []string{"start", "section"}) {
		t.Fatalf("fields = %v", got)
	}
	c.Fields["created_at"] = opsync.FieldChange{From: raw(`null`), To: raw(`1`)}
	if got := fields(Derive(c)); got != nil {
		t.Fatalf("a new task changed %v", got)
	}
	title := opsync.Change{Entity: "task", EntityID: "t", Fields: map[string]opsync.FieldChange{"title": {From: raw(`"a"`), To: raw(`"b"`)}}}
	if got := fields(Derive(title)); got != nil {
		t.Fatalf("a title edit changed %v", got)
	}
}
