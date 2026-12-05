package agenttools

import (
	"encoding/json"
	"strings"
	"testing"
)

// Inherited fields (OpenSpec change inherited-custom-fields): list_projects
// shows a sub-project's inherited fields first, each with the project that
// defines it, and a sub-project's task reads and writes them like its own.
func TestInheritedFieldsInTools(t *testing.T) {
	f := newFixture(t)
	f.kitchen("u1")
	f.put("u1", "project", "tiles", map[string]any{"name": "Tiles", "color": "#64748b", "archived": false, "position": 2, "parent_id": "kitchen"})
	f.put("u1", "field", "grout", map[string]any{"name": "Grout", "project_id": "tiles", "type": "text", "options": "", "position": 1})
	f.task("u1", "t1", "Wall", map[string]any{"project_id": "tiles", "fields.cost": 40})
	c := agent("u1")

	out := f.mustCall(c, "list_projects", map[string]any{})
	raw, _ := json.Marshal(out["projects"])
	var ps []struct {
		ID     string `json:"id"`
		Fields []struct {
			ID            string `json:"id"`
			InheritedFrom string `json:"inherited_from"`
		} `json:"fields"`
	}
	_ = json.Unmarshal(raw, &ps)
	var tiles []string
	for _, p := range ps {
		if p.ID != "tiles" {
			continue
		}
		for _, fd := range p.Fields {
			tiles = append(tiles, fd.ID+"<"+fd.InheritedFrom)
		}
	}
	want := []string{"cost<kitchen", "client<kitchen", "paid<kitchen", "grout<"}
	if len(tiles) != len(want) {
		t.Fatalf("tiles fields = %v (projects %s)", tiles, raw)
	}
	for i := range want {
		if tiles[i] != want[i] {
			t.Fatalf("tiles fields = %v, want %v", tiles, want)
		}
	}

	got := f.mustCall(c, "get_task", map[string]any{"id": "t1"})
	raw, _ = json.Marshal(got)
	var task struct {
		Task struct {
			Fields map[string]any `json:"fields"`
		} `json:"task"`
	}
	_ = json.Unmarshal(raw, &task)
	if task.Task.Fields["cost"] != float64(40) {
		t.Fatalf("inherited value not shown: %s", raw)
	}
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "t1", "fields": map[string]any{"cost": 55, "grout": "white"}}}})
	if v := string(f.get("u1", "t1")["fields.cost"]); v != "55" {
		t.Fatalf("inherited write = %s", v)
	}
}

// Workspace fields (OpenSpec change workspace-fields): list_projects lists a
// project's workspace fields first, each with the workspace that defines it,
// and a task reads and writes them like its own.
func TestWorkspaceFieldsInTools(t *testing.T) {
	f := newFixture(t)
	f.kitchen("u1")
	f.put("u1", "field", "stage", map[string]any{"name": "Stage", "workspace_id": nil, "type": "text", "options": "", "position": 1})
	f.task("u1", "t1", "Wall", map[string]any{"project_id": "kitchen", "fields.stage": "Quote"})
	c := agent("u1")

	out := f.mustCall(c, "list_projects", map[string]any{})
	raw, _ := json.Marshal(out["projects"])
	var ps []struct {
		ID     string `json:"id"`
		Fields []struct {
			ID        string `json:"id"`
			Workspace string `json:"workspace_id"`
		} `json:"fields"`
	}
	_ = json.Unmarshal(raw, &ps)
	var kitchen []string
	for _, p := range ps {
		if p.ID == "kitchen" {
			for _, fd := range p.Fields {
				kitchen = append(kitchen, fd.ID+"@"+fd.Workspace)
			}
		}
	}
	if len(kitchen) == 0 || kitchen[0] == "stage@" || !strings.HasPrefix(kitchen[0], "stage@") {
		t.Fatalf("kitchen fields = %v (projects %s)", kitchen, raw)
	}
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "t1", "fields": map[string]any{"stage": "Ordered"}}}})
	if v := string(f.get("u1", "t1")["fields.stage"]); v != `"Ordered"` {
		t.Fatalf("workspace field write = %s", v)
	}
}

// Global fields (global-fields D6): list_projects lists them first, with the
// workspace id "*", before the workspace's; values are written like any other.
func TestGlobalFieldsInTools(t *testing.T) {
	f := newFixture(t)
	f.kitchen("u1")
	f.put("u1", "field", "stage", map[string]any{"name": "Stage", "workspace_id": nil, "type": "text", "options": "", "position": 1})
	f.put("u1", "field", "billable", map[string]any{"name": "Billable", "workspace_id": "*", "type": "checkbox", "options": "", "position": 1})
	f.task("u1", "t1", "Wall", map[string]any{"project_id": "kitchen"})
	c := agent("u1")

	out := f.mustCall(c, "list_projects", map[string]any{})
	raw, _ := json.Marshal(out["projects"])
	var ps []struct {
		ID     string `json:"id"`
		Fields []struct {
			ID        string `json:"id"`
			Workspace string `json:"workspace_id"`
		} `json:"fields"`
	}
	_ = json.Unmarshal(raw, &ps)
	var kitchen []string
	for _, p := range ps {
		if p.ID == "kitchen" {
			for _, fd := range p.Fields {
				kitchen = append(kitchen, fd.ID+"@"+fd.Workspace)
			}
		}
	}
	if len(kitchen) < 2 || kitchen[0] != "billable@*" || !strings.HasPrefix(kitchen[1], "stage@") {
		t.Fatalf("kitchen fields = %v (projects %s)", kitchen, raw)
	}
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "t1", "fields": map[string]any{"billable": true}}}})
	if v := string(f.get("u1", "t1")["fields.billable"]); v != `true` {
		t.Fatalf("global field write = %s", v)
	}
}
