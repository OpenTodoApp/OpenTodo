package agenttools

import (
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func TestUpdateTasksParent(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.put("u1", "project", "p", map[string]any{"name": "Travel"})
	f.put("u1", "section", "s", map[string]any{"name": "Bookings", "project_id": "p"})
	f.task("u1", "trip", "Plan trip", map[string]any{"project_id": "p"})
	f.task("u1", "stay", "Find accommodation", map[string]any{"project_id": "p"})
	f.task("u1", "hotel", "Book hotel", map[string]any{"project_id": "p", "section_id": "s"})
	update := func(items ...map[string]any) {
		t.Helper()
		f.mustCall(c, "update_tasks", map[string]any{"updates": items})
	}
	update(map[string]any{"id": "hotel", "parent_id": "trip"})
	update(map[string]any{"id": "hotel", "priority": 1})
	if got := f.get("u1", "hotel"); got.String("parent_id") != "trip" || got.String("project_id") != "p" || got.String("section_id") != "s" {
		t.Fatalf("nested task = %v", got)
	}
	update(map[string]any{"id": "hotel", "parent_id": "stay"})
	if got := f.get("u1", "hotel").String("parent_id"); got != "stay" {
		t.Fatalf("new parent = %q", got)
	}
	// The first edit alone would form a cycle. The final tree is valid.
	update(map[string]any{"id": "stay", "parent_id": "hotel"}, map[string]any{"id": "hotel", "parent_id": nil})
	if f.get("u1", "stay").String("parent_id") != "hotel" || !opsync.IsNull(f.get("u1", "hotel")["parent_id"]) {
		t.Fatal("expected hotel at the top level with stay underneath")
	}
	shareWith(f, "p", opsync.RoleViewer)
	if _, err := f.call(agent("u2"), "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "stay", "parent_id": nil}}}); toolCode(err) != "forbidden" {
		t.Fatalf("viewer edit: %v", err)
	}
}

func TestUpdateTasksRejectsInvalidParent(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.task("u1", "a", "A", nil)
	f.task("u1", "b", "B", nil)
	f.task("u1", "child", "Child", map[string]any{"parent_id": "a"})
	// A deleted task keeps its parent link. Restoring it must not reveal a cycle.
	f.task("u1", "deleted", "Deleted", map[string]any{"parent_id": "a", "deleted_at": 1})
	f.task("u1", "grandchild", "Grandchild", map[string]any{"parent_id": "deleted"})
	f.task("u2", "private", "Private", nil)
	f.put("u1", "project", "p", map[string]any{"name": "Travel"})
	f.task("u1", "other", "Other project", map[string]any{"project_id": "p"})
	for _, parent := range []any{"a", "child", "grandchild", "b", "other", "", "  ", 42} {
		_, err := f.call(c, "update_tasks", map[string]any{"updates": []any{
			map[string]any{"id": "b", "parent_id": "a", "title": "Changed"},
			map[string]any{"id": "a", "parent_id": parent},
		}})
		b := f.get("u1", "b")
		if !isArgErr(err) || b.String("title") != "B" || !opsync.IsNull(b["parent_id"]) || !opsync.IsNull(f.get("u1", "a")["parent_id"]) {
			t.Fatalf("parent %v: expected atomic rejection, got %v", parent, err)
		}
	}
	for _, parent := range []string{"missing", "deleted", "private"} {
		if _, err := f.call(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "a", "parent_id": parent}}}); toolCode(err) != "not_found" {
			t.Fatalf("parent %q: %v", parent, err)
		}
	}
}
