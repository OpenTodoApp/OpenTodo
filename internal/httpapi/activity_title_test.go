package httpapi

import (
	"testing"
)

// titleThenEnv: alice's task "Title 1" in the shared project Home is renamed by
// bob to "Title 2", commented on by bob while it is called that, and renamed by
// alice to "Title 3" (OpenSpec change activity-title-then).
func titleThenEnv(t *testing.T) (*shareEnv, string) {
	t.Helper()
	se := newShareEnv(t)
	se.share(se.alice, "bob@example.com", "editor")
	resp, out := se.alice.do("POST", "/api/v1/tasks", map[string]any{"title": "Title 1", "project_id": se.project})
	se.alice.mustStatus(resp, 201, out)
	task := out["id"].(string)
	resp, out = se.alice.do("GET", "/api/v1/tasks/"+task+"/activity", nil)
	se.alice.mustStatus(resp, 200, out)
	t0 := int64(out["events"].([]any)[0].(map[string]any)["ts"].(float64))
	sync := func(c *env, device string, ops ...map[string]any) {
		t.Helper()
		for _, op := range ops {
			op["device"] = device
		}
		resp, out := c.do("POST", "/api/v1/sync", map[string]any{"device": device, "ops": ops})
		c.mustStatus(resp, 200, out)
	}
	sync(se.bob, "bob-phone", map[string]any{"id": "rn2", "entity": "task", "entityId": task, "field": "title", "value": "Title 2", "ts": t0 + 60_000})
	sync(se.bob, "bob-phone",
		map[string]any{"id": "cm1", "entity": "comment", "entityId": "c-then", "field": "task_id", "value": task, "ts": t0 + 90_000},
		map[string]any{"id": "cm2", "entity": "comment", "entityId": "c-then", "field": "body", "value": "Looks good", "ts": t0 + 90_000},
		map[string]any{"id": "cm3", "entity": "comment", "entityId": "c-then", "field": "author_id", "value": se.ids["bob"], "ts": t0 + 90_000},
		map[string]any{"id": "cm4", "entity": "comment", "entityId": "c-then", "field": "created_at", "value": t0 + 90_000, "ts": t0 + 90_000})
	sync(se.alice, "alice-laptop", map[string]any{"id": "rn3", "entity": "task", "entityId": task, "field": "title", "value": "Title 3", "ts": t0 + 120_000})
	return se, task
}

// titlesByEvent maps each event of a task (by its first op id) to its
// taskTitleThen, checking taskTitle stays the current title.
func titlesByEvent(t *testing.T, c *env, path, task string) map[string]any {
	t.Helper()
	resp, out := c.do("GET", path, nil)
	c.mustStatus(resp, 200, out)
	got := map[string]any{}
	for _, x := range out["events"].([]any) {
		ev := x.(map[string]any)
		if ev["taskId"] != task {
			continue
		}
		if ev["taskTitle"] != "Title 3" {
			t.Fatalf("%s: taskTitle is not the current title: %v", path, ev)
		}
		key := ev["kind"].(string)
		if key == "edited" {
			key += "/" + ev["changes"].([]any)[0].(map[string]any)["to"].(string)
		}
		got[key] = ev["taskTitleThen"]
	}
	return got
}

func TestActivityTitleThenOnEveryRoute(t *testing.T) {
	se, task := titleThenEnv(t)
	resp, out := se.alice.do("GET", "/api/v1/workspaces", nil)
	se.alice.mustStatus(resp, 200, out)
	ws := ""
	for _, x := range out["workspaces"].([]any) {
		if m := x.(map[string]any); m["default"] == true {
			ws = m["id"].(string)
		}
	}
	want := map[string]any{"created": "Title 1", "edited/Title 2": "Title 2", "commented": "Title 2", "edited/Title 3": "Title 3"}
	for _, path := range []string{
		"/api/v1/tasks/" + task + "/activity",
		"/api/v1/projects/" + se.project + "/activity",
		"/api/v1/activity",
		"/api/v1/workspaces/" + ws + "/activity",
	} {
		got := titlesByEvent(t, se.alice, path, task)
		for k, v := range want {
			if got[k] != v {
				t.Errorf("%s: %s carries %v, want %v (all: %v)", path, k, got[k], v, got)
			}
		}
	}
	// Bob reads the same titles from the shared project.
	if got := titlesByEvent(t, se.bob, "/api/v1/projects/"+se.project+"/activity", task); got["commented"] != "Title 2" || got["created"] != "Title 1" {
		t.Fatalf("bob = %v", got)
	}
}

func TestActivityTitleThenPagesAndAccess(t *testing.T) {
	se, task := titleThenEnv(t)
	// One event a page: every page still carries its own title at the time.
	got := map[string]any{}
	cursor := ""
	for range 10 {
		path := "/api/v1/tasks/" + task + "/activity?limit=1"
		if cursor != "" {
			path += "&before=" + cursor
		}
		resp, out := se.bob.do("GET", path, nil)
		se.bob.mustStatus(resp, 200, out)
		for _, x := range out["events"].([]any) {
			ev := x.(map[string]any)
			got[ev["id"].(string)] = ev["taskTitleThen"]
		}
		if out["more"] != true {
			break
		}
		cursor = out["cursor"].(string)
	}
	if got["rn2"] != "Title 2" || got["cm1"] != "Title 2" || got["rn3"] != "Title 3" || len(got) != 4 {
		t.Fatalf("paged titles = %v", got)
	}
	// No credentials, or no access: the error, and no title.
	anon := newClientFor(se.alice)
	resp, out := anon.do("GET", "/api/v1/projects/"+se.project+"/activity", nil)
	anon.mustStatus(resp, 401, out)
	resp, out = se.carol.do("GET", "/api/v1/projects/"+se.project+"/activity", nil)
	se.carol.mustStatus(resp, 404, out)
	if out["error"].(map[string]any)["code"] != "not_found" {
		t.Fatalf("carol = %v", out)
	}
}
