package agenttools

import (
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// OpenSpec change wont-do, design D1, D2: complete_tasks with wont_do closes
// tasks as completed and skipped; a series skips its occurrence; reopen_tasks
// clears the mark.
func TestCompleteTasksWontDo(t *testing.T) {
	f := newFixture(t)
	f.task("u1", "t1", "Repaint the fence", nil)
	f.task("u1", "s1", "Weekly review", map[string]any{"recurrence": "every week", "due": map[string]any{"date": "2026-10-12"}})
	c := agent("u1")
	out := f.mustCall(c, "complete_tasks", map[string]any{"ids": []string{"t1", "s1"}, "wont_do": true})
	if out["changed"] != 2 {
		t.Fatalf("complete = %v", out)
	}
	t1 := f.get("u1", "t1")
	if isOpenEntity(t1) || string(t1["skipped"]) != "true" {
		t.Fatalf("t1 = %v", t1)
	}
	series := f.get("u1", "s1")
	if !isOpenEntity(series) || string(series["due"]) != `{"date":"2026-10-19"}` || string(series["skipped"]) == "true" {
		t.Fatalf("series = %v", series)
	}
	if occ := f.get("u1", opsync.OccurrenceID("s1", "2026-10-12")); occ == nil || string(occ["skipped"]) != "true" {
		t.Fatalf("occurrence = %v", occ)
	}
	f.mustCall(c, "reopen_tasks", map[string]any{"ids": []string{"t1"}})
	if t1 = f.get("u1", "t1"); !isOpenEntity(t1) || string(t1["skipped"]) != "false" {
		t.Fatalf("reopened = %v", t1)
	}
	if _, err := f.call(c, "complete_tasks", map[string]any{"ids": []string{"t1"}, "wont_do": "yes"}); !isArgErr(err) {
		t.Fatalf("bad wont_do: %v", err)
	}
}
