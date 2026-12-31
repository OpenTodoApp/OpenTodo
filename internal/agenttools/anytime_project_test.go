package agenttools

import (
	"encoding/json"
	"maps"
	"slices"
	"strings"
	"testing"
)

// TestOutOfAnytimeTool (OpenSpec change keep-project-out-of-anytime):
// update_project writes out_of_anytime and refuses a non-boolean, project output
// carries it, and list_tasks with view anytime leaves out the project and its
// sub-projects unless the call names a project.
func TestOutOfAnytimeTool(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.put("u1", "project", "shop", map[string]any{"name": "Shopping", "created_at": 1})
	f.put("u1", "project", "bakery", map[string]any{"name": "Bakery", "parent_id": "shop", "created_at": 1})
	f.put("u1", "task", "milk", map[string]any{"title": "Milk", "project_id": "shop", "created_at": 1})
	f.put("u1", "task", "bread", map[string]any{"title": "Bread", "project_id": "bakery", "created_at": 1})
	f.put("u1", "task", "call", map[string]any{"title": "Call", "created_at": 1})
	anytime := func(extra map[string]any) []string {
		t.Helper()
		in := map[string]any{"view": "anytime"}
		maps.Copy(in, extra)
		var ids []string
		for _, task := range f.mustCall(c, "list_tasks", in)["tasks"].([]taskOut) {
			ids = append(ids, task.ID)
		}
		slices.Sort(ids)
		return ids
	}
	if got := anytime(nil); !slices.Equal(got, []string{"bread", "call", "milk"}) {
		t.Fatalf("anytime before = %v", got)
	}
	f.mustCall(c, "update_project", map[string]any{"id": "shop", "out_of_anytime": true})
	if !f.entity("u1", "project", "shop").Bool("out_of_anytime") {
		t.Fatal("update_project did not set out_of_anytime")
	}
	if _, err := f.call(c, "update_project", map[string]any{"id": "shop", "out_of_anytime": "yes"}); !isArgErr(err) {
		t.Fatalf("out_of_anytime yes: %v", err)
	}
	raw, _ := json.Marshal(f.mustCall(Caller{UserID: "u1", Scope: "read"}, "list_projects", nil)["projects"])
	if !strings.Contains(string(raw), `"out_of_anytime":true`) || !strings.Contains(string(raw), `"out_of_anytime":false`) {
		t.Fatalf("projects = %s", raw)
	}
	if got := anytime(nil); !slices.Equal(got, []string{"call"}) {
		t.Fatalf("anytime = %v", got)
	}
	if got := anytime(map[string]any{"project_id": "bakery"}); !slices.Equal(got, []string{"bread"}) {
		t.Fatalf("anytime of the project = %v", got)
	}
}
