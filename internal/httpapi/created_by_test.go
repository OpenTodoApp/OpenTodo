package httpapi

import (
	"testing"
	"time"
)

// OpenSpec change task-created-by: the REST task JSON says who created a task
// (task 2.1), a client cannot set or change it (task 2.2), and an occurrence
// record names the series' creator, not whoever completed it (task 2.3).

func TestRestTaskCarriesCreatedBy(t *testing.T) {
	se := newShareEnv(t)
	se.share(se.alice, "bob@example.com", "editor")
	resp, out := se.alice.do("GET", "/api/v1/tasks/"+se.task, nil)
	se.alice.mustStatus(resp, 200, out)
	if out["created_by"] != se.ids["alice"] {
		t.Fatalf("created_by = %v, want alice", out["created_by"])
	}
	// Bob adds an item to the shared project: every member reads him as its creator.
	resp, out = se.bob.do("POST", "/api/v1/tasks", map[string]any{"title": "Bread", "project_id": se.project})
	se.bob.mustStatus(resp, 201, out)
	if out["created_by"] != se.ids["bob"] {
		t.Fatalf("bob's task created_by = %v", out["created_by"])
	}
	resp, out = se.alice.do("GET", "/api/v1/tasks?project_id="+se.project, nil)
	se.alice.mustStatus(resp, 200, out)
	by := map[string]any{}
	for _, raw := range out["tasks"].([]any) {
		task := raw.(map[string]any)
		by[task["title"].(string)] = task["created_by"]
	}
	if by["Milk"] != se.ids["alice"] || by["Bread"] != se.ids["bob"] {
		t.Fatalf("list created_by = %v", by)
	}
	// Editing a task someone else created keeps its creator.
	resp, out = se.bob.do("PATCH", "/api/v1/tasks/"+se.task, map[string]any{"title": "Oat milk", "created_at": 5})
	se.bob.mustStatus(resp, 200, out)
	if out["created_by"] != se.ids["alice"] {
		t.Fatalf("edited created_by = %v, want alice", out["created_by"])
	}
}

func TestRestCreatedByIsNotWritable(t *testing.T) {
	e := registeredEnv(t)
	me := meID(t, e)
	resp, out := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Claimed", "created_by": "someone-else"})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("create with another creator = %d %v", resp.StatusCode, out)
	}
	// An echo of what the server writes anyway is accepted: null or the caller.
	for _, v := range []any{nil, me} {
		resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Echo", "created_by": v})
		e.mustStatus(resp, 201, out)
		if out["created_by"] != me {
			t.Fatalf("created_by = %v after posting %v", out["created_by"], v)
		}
	}
	id := out["id"].(string)
	for _, v := range []any{"someone-else", nil} {
		resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"created_by": v})
		if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Fatalf("patch created_by %v = %d %v", v, resp.StatusCode, out)
		}
	}
	// The stored value sent back with an edit is fine.
	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"title": "Echoed", "created_by": me})
	e.mustStatus(resp, 200, out)
	if out["created_by"] != me || out["title"] != "Echoed" {
		t.Fatalf("echo patch = %v", out)
	}
}

func TestRestOccurrenceRecordKeepsSeriesCreator(t *testing.T) {
	se := newShareEnv(t)
	se.share(se.alice, "bob@example.com", "editor")
	today := dayOffset(0)
	resp, out := se.alice.do("POST", "/api/v1/tasks", map[string]any{"title": "Bins out", "project_id": se.project, "recurrence": "every day", "due": map[string]any{"date": today}})
	se.alice.mustStatus(resp, 201, out)
	id := out["id"].(string)
	resp, out = se.bob.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"completed_at": time.Now().UnixMilli()})
	se.bob.mustStatus(resp, 200, out)
	resp, out = se.alice.do("GET", "/api/v1/tasks/"+occurrenceID(id, today), nil)
	se.alice.mustStatus(resp, 200, out)
	if out["created_by"] != se.ids["alice"] || out["completed_by"] != se.ids["bob"] {
		t.Fatalf("record = created_by %v, completed_by %v; want alice, bob", out["created_by"], out["completed_by"])
	}
}
