package httpapi

import (
	"reflect"
	"testing"
	"time"
)

func TestTaskQuery(t *testing.T) {
	se := newShareEnv(t)
	e := se.alice
	se.share(e, "bob@example.com", "viewer")
	create := func(collection string, fields map[string]any) string {
		t.Helper()
		resp, out := e.do("POST", "/api/v1/"+collection, fields)
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	other := create("workspaces", map[string]any{"name": "Private"})
	private := create("tasks", map[string]any{"title": "Private", "workspace_id": other})
	work := create("workspaces", map[string]any{"name": "Work"})
	parent := create("tasks", map[string]any{"workspace_id": work, "title": "Inbox"})
	sub := create("tasks", map[string]any{"parent_id": parent, "title": "Child"})
	root := create("projects", map[string]any{"name": "Release", "workspace_id": work})
	project := create("projects", map[string]any{"name": "Steps", "parent_id": root, "flow_mode": "sequential"})
	first := create("tasks", map[string]any{"title": "First", "project_id": project, "position": 1, "priority": 1})
	second := create("tasks", map[string]any{"title": "Second", "project_id": project, "position": 2})
	blocked := create("tasks", map[string]any{"title": "Waiting", "workspace_id": work, "blocked_by": []string{first}})
	late := create("tasks", map[string]any{"title": "Later", "workspace_id": work, "start": "2099-12-01"})
	view := create("views", map[string]any{"name": "Ready", "workspace_id": work, "query": "available"})
	home := create("views", map[string]any{"name": "Home", "query": "open"})
	resp, out := e.do("POST", "/api/v1/tokens", map[string]any{"name": "Work", "scope": "read", "workspaces": []string{work}})
	e.mustStatus(resp, 201, out)
	auth := bearer(out["secret"].(string))
	c := e.bearerClient()
	call := func(method, path string, body any, status int) map[string]any {
		t.Helper()
		res, data := c.do(method, "/api/v1/"+path, body, auth...)
		e.mustStatus(res, status, data)
		return data
	}
	t.Run("effective placement and state", func(t *testing.T) {
		res, body := e.do("GET", "/api/v1/tasks?include_state=true&workspace_id="+work, nil)
		e.mustStatus(res, 200, body)
		state, ok := body["task_state"].(map[string]any)
		if !ok || len(state) != 6 || len(body["tasks"].([]any)) != 6 {
			t.Fatalf("want 6 Work tasks with state, got %v", state)
		}
		for _, id := range []string{parent, sub, first, second, blocked, late} {
			st := state[id].(map[string]any)
			available := id == parent || id == sub || id == first
			if st["workspace_id"] != work || st["blocked"] != (id == blocked) ||
				st["waiting_in_sequence"] != (id == second) || st["available"] != available {
				t.Errorf("%s: %v", id, st)
			}
		}
		selected := call("GET", "tasks?include_state=true&project_id="+project, nil, 200)["task_state"].(map[string]any)
		if len(selected) != 2 || selected[first].(map[string]any)["blocks"] != float64(1) {
			t.Fatalf("project state: %v", selected)
		}
		if _, ok := call("GET", "tasks", nil, 200)["task_state"]; ok {
			t.Fatal("state must be opt-in")
		}
	})
	t.Run("same evaluator for saved and unsaved", func(t *testing.T) {
		before := countOps(t, e)
		saved := call("GET", "views/"+view+"/tasks", nil, 200)
		q := call("POST", "tasks/query", map[string]any{"query": "available", "workspace_id": work}, 200)
		if countOps(t, e) != before {
			t.Fatal("preview or saved list wrote an operation")
		}
		if len(q["tasks"].([]any)) != 3 || !reflect.DeepEqual(q, saved) {
			t.Fatalf("saved = %v, query = %v", saved, q)
		}
		b := call("POST", "tasks/query", map[string]any{"query": "blocked"}, 200)["tasks"].([]any)
		if len(b) != 1 || b[0].(map[string]any)["id"] != blocked {
			t.Fatalf("blocked = %v", b)
		}
	})
	t.Run("omitted workspace searches only visible workspaces", func(t *testing.T) {
		body := map[string]any{"query": "open"}
		res, all := e.do("POST", "/api/v1/tasks/query", body)
		e.mustStatus(res, 200, all)
		limited := call("POST", "tasks/query", body, 200)
		hasPrivate := func(res map[string]any) bool {
			for _, row := range res["tasks"].([]any) {
				if row.(map[string]any)["id"] == private {
					return true
				}
			}
			return false
		}
		if !hasPrivate(all) || hasPrivate(limited) || len(limited["tasks"].([]any)) != 6 {
			t.Error("an unqualified query must stay within the caller's workspaces")
		}
	})
	t.Run("restricted names and rows", func(t *testing.T) {
		call("GET", "views/"+home+"/tasks", nil, 404)
		call("GET", "tasks?workspace_id=unknown", nil, 404)
		call("GET", "tasks?workspace_id="+other, nil, 404)
		call("GET", "tasks?workspace_id="+work+"&workspace_id="+other, nil, 400)
		call("GET", "tasks?workspace_id=", nil, 400)
		call("POST", "tasks/query", map[string]any{"workspace_id": other, "query": "open"}, 404)
		call("POST", "tasks/query", map[string]any{"workspace_id": "unknown", "query": "open"}, 404)
		for _, name := range []string{"assigned: bob", "#Home"} {
			result := call("POST", "tasks/query", map[string]any{"query": name}, 200)
			if len(result["warnings"].([]any)) != 1 || len(result["tasks"].([]any)) != 0 {
				t.Errorf("hidden name %q: %v", name, result)
			}
		}
		addByEmail(e, se.carol, "/api/v1/workspaces/"+work+"/members", "carol@example.com", "member")
		addByEmail(e, se.carol, "/api/v1/projects/"+root+"/members", "carol@example.com", "viewer")
		visible := call("POST", "tasks/query", map[string]any{"query": "assigned: carol"}, 200)
		if len(visible["warnings"].([]any)) != 0 {
			t.Errorf("visible member: %v", visible)
		}
	})
}

func TestTaskQueryErrors(t *testing.T) {
	e := registeredEnv(t)
	const path = "/api/v1/tasks/query"
	resp, out := newClientFor(e).do("POST", path, map[string]any{"query": "open"})
	e.mustStatus(resp, 401, out)
	for _, body := range []map[string]any{{}, {"query": " "}, {"query": "("}, {"query": "open", "extra": true}, {"query": "open", "workspace_id": ""}} {
		resp, out = e.do("POST", path, body)
		e.mustStatus(resp, 400, out)
	}
}

func TestTaskQueryCrossWorkspaceDependency(t *testing.T) {
	e := registeredEnv(t)
	post := func(path string, body map[string]any) map[string]any {
		t.Helper()
		resp, out := e.do("POST", "/api/v1/"+path, body)
		e.mustStatus(resp, 201, out)
		return out
	}
	work := post("workspaces", map[string]any{"name": "Work"})["id"].(string)
	personal := post("tasks", map[string]any{"title": "Personal"})["id"].(string)
	task := post("tasks", map[string]any{"title": "Work", "workspace_id": work, "blocked_by": []string{personal}})["id"].(string)
	view := post("views", map[string]any{"name": "Work", "workspace_id": work, "query": "open"})["id"].(string)
	c := e.bearerClient()
	both := e.token("read")
	for _, tc := range []struct {
		filter  string
		blocked bool
	}{
		{"", true},
		{"&workspace_id=" + work, false},
	} {
		resp, out := c.do("GET", "/api/v1/tasks?include_state=true"+tc.filter, nil, bearer(both)...)
		e.mustStatus(resp, 200, out)
		state := out["task_state"].(map[string]any)[task].(map[string]any)
		if state["blocked"] != tc.blocked || state["available"] != !tc.blocked {
			t.Errorf("workspace filter %q: got %v, want blocked=%t", tc.filter, state, tc.blocked)
		}
	}

	secret := post("tokens", map[string]any{"name": "Work", "workspaces": []string{work}, "scope": "read"})["secret"].(string)
	for _, path := range []string{"tasks?include_state=true", "views/" + view + "/tasks", "tasks/query"} {
		method := "GET"
		var body any
		if path == "tasks/query" {
			method, body = "POST", map[string]any{"query": "open"}
		}
		resp, out := c.do(method, "/api/v1/"+path, body, bearer(secret)...)
		e.mustStatus(resp, 200, out)
		rows := out["tasks"].([]any)
		if len(rows) != 1 {
			t.Fatalf("%s: want one visible task", path)
		}
		if ids, _ := rows[0].(map[string]any)["blocked_by"].([]any); len(ids) != 0 {
			t.Errorf("%s returned a private dependency", path)
		}
	}
}

func TestTaskQueryLogicalDayAndCompletion(t *testing.T) {
	e := registeredEnv(t)
	// 23:00 the previous day in the device's last reported time zone.
	e.now.Freeze(time.Date(2026, 12, 10, 6, 0, 0, 0, time.UTC))
	resp, out := e.do("POST", "/api/v1/sync", map[string]any{"device": "devA", "cursor": 0, "ops": []any{}, "tzOffset": -420})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Today", "start": "2026-12-10", "priority": 1})
	e.mustStatus(resp, 201, out)
	id := out["id"].(string)
	query := func(q string, completed bool) int {
		t.Helper()
		resp, out := e.do("POST", "/api/v1/tasks/query", map[string]any{"query": q, "show_completed": completed})
		e.mustStatus(resp, 200, out)
		return len(out["tasks"].([]any))
	}
	check := func(want bool) {
		t.Helper()
		resp, out := e.do("GET", "/api/v1/tasks?include_state=true", nil)
		e.mustStatus(resp, 200, out)
		state := out["task_state"].(map[string]any)[id].(map[string]any)
		if state["available"] != want || (query("available", false) == 1) != want {
			t.Errorf("expected state and filter availability %t, got %v", want, state)
		}
	}
	check(false)
	e.now.Advance(2 * time.Hour)
	check(true)
	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"completed_at": e.now.Now().UnixMilli()})
	e.mustStatus(resp, 200, out)
	check(false)
	if query("p1", false) != 0 || query("p1", true) != 1 || query("open", true) != 0 {
		t.Fatal("show_completed should include completed matches unless the query names a state")
	}
}
