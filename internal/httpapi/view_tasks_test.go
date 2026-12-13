package httpapi

import (
	"slices"
	"testing"
)

// GET /api/v1/views/{id}/tasks (OpenSpec change rest-view-tasks): the tasks a
// saved view matches now, in its sort, evaluated on the server.
func TestViewTasks(t *testing.T) {
	e := registeredEnv(t)
	create := func(path string, body map[string]any) string {
		t.Helper()
		resp, out := e.do("POST", path, body)
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	home := create("/api/v1/projects", map[string]any{"name": "Home"})
	old := create("/api/v1/projects", map[string]any{"name": "Old"})
	label := create("/api/v1/labels", map[string]any{"name": "errands"})
	errand := func(title string, extra map[string]any) string {
		body := map[string]any{"title": title, "project_id": home, "labels": []any{label}}
		for k, v := range extra {
			body[k] = v
		}
		return create("/api/v1/tasks", body)
	}
	paint := errand("Paint", map[string]any{"priority": 1, "due": map[string]any{"date": "2026-11-20"}})
	post := errand("Post office", map[string]any{"priority": 3, "due": map[string]any{"date": "2026-11-18"}})
	keys := errand("Copy keys", nil)
	done := errand("Bank", nil)
	archived := errand("Archived", map[string]any{"project_id": old})
	create("/api/v1/tasks", map[string]any{"title": "Not an errand", "project_id": home})
	for path, body := range map[string]map[string]any{
		"/api/v1/tasks/" + done:   {"completed_at": 1760000000000},
		"/api/v1/projects/" + old: {"archived": true},
	} {
		resp, out := e.do("PATCH", path, body)
		e.mustStatus(resp, 200, out)
	}
	view := create("/api/v1/views", map[string]any{"name": "Errands", "query": "@errands"})

	ids := func(want ...string) {
		t.Helper()
		resp, out := e.do("GET", "/api/v1/views/"+view+"/tasks", nil)
		e.mustStatus(resp, 200, out)
		var got []string
		for _, x := range out["tasks"].([]any) {
			task := x.(map[string]any)
			if _, ok := task["fields"]; !ok {
				t.Fatalf("task without the REST shape: %v", task)
			}
			got = append(got, task["id"].(string))
		}
		if !slices.Equal(got, want) {
			t.Fatalf("view tasks = %v, want %v (paint %s, post %s, keys %s, done %s, archived %s)", got, want, paint, post, keys, done, archived)
		}
		if w, ok := out["warnings"].([]any); !ok || len(w) != 0 {
			t.Fatalf("warnings = %v", out["warnings"])
		}
	}
	// Due ascending: dated first, undated last; open tasks only; archived projects left out.
	ids(post, paint, keys)
	patch := func(body map[string]any) {
		t.Helper()
		resp, out := e.do("PATCH", "/api/v1/views/"+view, body)
		e.mustStatus(resp, 200, out)
	}
	patch(map[string]any{"sort_by": "priority", "sort_dir": "desc"})
	ids(paint, post, keys)
	patch(map[string]any{"sort_by": "due", "sort_dir": "desc"})
	ids(paint, post, keys)
	patch(map[string]any{"sort_by": "title", "sort_dir": "asc", "show_completed": true})
	ids(done, keys, paint, post)
	patch(map[string]any{"sort_by": "position", "sort_dir": "asc", "show_completed": false, "manual_order": []any{keys, paint}})
	ids(keys, paint, post)

	// An unknown name is a warning, not an error.
	patch(map[string]any{"query": "@nowhere"})
	resp, out := e.do("GET", "/api/v1/views/"+view+"/tasks", nil)
	e.mustStatus(resp, 200, out)
	if w, _ := out["warnings"].([]any); len(w) != 1 || len(out["tasks"].([]any)) != 0 {
		t.Fatalf("unknown label: %v", out)
	}

	// A dashboard has no query of its own; an unknown or deleted view is 404.
	dash := create("/api/v1/views", map[string]any{"name": "Board", "kind": "dashboard", "panels": []any{view}})
	resp, out = e.do("GET", "/api/v1/views/"+dash+"/tasks", nil)
	e.mustStatus(resp, 400, out)
	resp, out = e.do("GET", "/api/v1/views/missing/tasks", nil)
	e.mustStatus(resp, 404, out)
	resp, out = newClientFor(e).do("GET", "/api/v1/views/"+view+"/tasks", nil)
	e.mustStatus(resp, 401, out)
}

// A project's position is written through PATCH like its other fields, so a
// client reorders projects as the app does (GitHub issue 2764).
func TestProjectPositionPatch(t *testing.T) {
	e := registeredEnv(t)
	resp, out := e.do("POST", "/api/v1/projects", map[string]any{"name": "Home"})
	e.mustStatus(resp, 201, out)
	id := out["id"].(string)
	resp, out = e.do("PATCH", "/api/v1/projects/"+id, map[string]any{"position": 1500.5})
	e.mustStatus(resp, 200, out)
	if out["position"] != 1500.5 {
		t.Fatalf("position = %v", out["position"])
	}
	resp, out = e.do("PATCH", "/api/v1/projects/"+id, map[string]any{"position": "first"})
	e.mustStatus(resp, 400, out)
}
