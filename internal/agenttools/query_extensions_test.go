package agenttools

import (
	"encoding/json"
	"slices"
	"testing"
)

func taskIDsFromOut(out map[string]any) []string {
	tasks, _ := out["tasks"].([]taskOut)
	ids := make([]string, 0, len(tasks))
	for _, task := range tasks {
		ids = append(ids, task.ID)
	}
	return ids
}

// TestListTasksViewsFiltersAndSearchProject (OpenSpec change mcp-query-filters):
// list_tasks gains completed/unfinished/in-progress/overdue views, assignee and
// multiple-label filters, search_tasks can be limited to a project, and the new
// lookups expose assignable people and field definitions.
func TestListTasksViewsFiltersAndSearchProject(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.task("u1", "t-done", "Finished", map[string]any{"completed_at": f.ts + 100})
	f.task("u1", "t-past", "Past deadline", map[string]any{"deadline": "2026-10-01", "assignee_id": "u1"})
	f.task("u1", "t-future", "Future deadline", map[string]any{"deadline": "2026-10-20"})
	f.task("u1", "t-duepast", "Past due", map[string]any{"due": map[string]any{"date": "2026-10-01"}})
	f.task("u1", "t-none", "No date", nil)
	f.put("u1", "label", "l1", map[string]any{"name": "alpha"})
	f.put("u1", "label", "l2", map[string]any{"name": "beta"})
	f.put("u1", "project", "p1", map[string]any{"name": "Work"})
	f.task("u1", "t-both", "Needle both", map[string]any{"labels": []string{"l1", "l2"}, "project_id": "p1"})
	f.task("u1", "t-one", "Needle one", map[string]any{"labels": []string{"l1"}, "project_id": "p1"})
	f.task("u1", "t-other", "Needle other", map[string]any{"labels": []string{"l1", "l2"}})

	expect := func(name string, args map[string]any, want ...string) {
		t.Helper()
		got := taskIDsFromOut(f.mustCall(c, "list_tasks", args))
		slices.Sort(got)
		slices.Sort(want)
		if !slices.Equal(got, want) {
			t.Fatalf("%s(%v) = %v, want %v", name, args, got, want)
		}
	}
	expect("completed", map[string]any{"view": "completed"}, "t-done")
	expect("done alias", map[string]any{"view": "done"}, "t-done")
	expect("unfinished", map[string]any{"view": "unfinished"}, "t-past")
	expect("in-progress", map[string]any{"view": "in-progress"}, "t-both", "t-duepast", "t-future", "t-none", "t-one", "t-other")
	expect("overdue", map[string]any{"view": "overdue"}, "t-duepast")
	expect("assignee me", map[string]any{"assignee": "me"}, "t-past")
	expect("labels all", map[string]any{"label": []string{"alpha", "beta"}}, "t-both", "t-other")
	expect("labels argument", map[string]any{"labels": []string{"alpha", "beta"}}, "t-both", "t-other")
	expect("label string", map[string]any{"label": "beta"}, "t-both", "t-other")
	if _, err := f.call(c, "list_tasks", map[string]any{"label": []string{"alpha", "missing"}}); !isArgErr(err) {
		t.Fatalf("unknown label: %v", err)
	}

	got := taskIDsFromOut(f.mustCall(c, "search_tasks", map[string]any{"query": "needle", "project_id": "p1"}))
	slices.Sort(got)
	if !slices.Equal(got, []string{"t-both", "t-one"}) {
		t.Fatalf("search_tasks project = %v", got)
	}
	if _, err := f.call(c, "search_tasks", map[string]any{"query": "needle", "project_id": "missing"}); !isArgErr(err) {
		t.Fatalf("unknown project: %v", err)
	}

	var membersOut struct {
		Members []struct {
			ID string `json:"id"`
		} `json:"members"`
	}
	raw, _ := json.Marshal(f.mustCall(c, "list_members", map[string]any{"project_id": "p1"}))
	_ = json.Unmarshal(raw, &membersOut)
	if len(membersOut.Members) != 1 || membersOut.Members[0].ID != "u1" {
		t.Fatalf("list_members = %s", raw)
	}
	var fieldsOut struct {
		Builtin []struct {
			ID string `json:"id"`
		} `json:"builtin_fields"`
	}
	raw, _ = json.Marshal(f.mustCall(c, "list_fields", map[string]any{"project_id": "p1"}))
	_ = json.Unmarshal(raw, &fieldsOut)
	if len(fieldsOut.Builtin) != 3 {
		t.Fatalf("list_fields = %s", raw)
	}
}
