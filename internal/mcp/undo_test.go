package mcp

import (
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
)

// undo_write (OpenSpec change mcp-undo-write, #3506).
func TestUndoWrite(t *testing.T) {
	f := newFixture(t)
	x := agenttools.NewExclusions(f.sync.DB())
	f.srv = New(f.sync, Options{Tools: agenttools.New(f.sync, agenttools.Options{Now: func() time.Time { return f.now }, Exclusions: x})})
	f.now = time.Now()
	agent := agenttools.Caller{UserID: "u1", TokenID: "tk", TokenName: "Desk", Scope: "agent", OwnerAllowsWrites: true, UserAllowsWrites: true}
	other := agent
	other.TokenID = "tk2"
	call := func(c agenttools.Caller, name string, a map[string]any) map[string]any {
		t.Helper()
		return f.as(c, "tools/call", map[string]any{"name": name, "arguments": a})
	}
	ok := func(r map[string]any) map[string]any {
		t.Helper()
		res, _ := r["result"].(map[string]any)
		if res == nil || res["isError"] == true {
			t.Fatalf("call failed: %v", r)
		}
		return res["structuredContent"].(map[string]any)
	}
	refused := func(r map[string]any) bool {
		res, _ := r["result"].(map[string]any)
		return r["error"] != nil || res["isError"] == true
	}
	f.put("u1", "project", "home", map[string]any{"name": "Home", "color": "#2563eb", "position": 1, "created_at": 1})
	f.put("u1", "project", "work", map[string]any{"name": "Work", "color": "#2563eb", "position": 2, "created_at": 1})
	f.task("u1", "t1", "Paint the hall", map[string]any{"project_id": "home", "priority": 3})
	f.task("u1", "t2", "Fix the shelf", map[string]any{"project_id": "home"})
	project := func(id string) string {
		v, _ := f.sync.Get(t.Context(), "u1", "task", id)
		return v.String("project_id")
	}

	// "Undo that move": the assistant moved both tasks to the wrong project.
	moved := ok(call(agent, "move_tasks", map[string]any{"ids": []string{"t1", "t2"}, "project_id": "work"}))
	wid, _ := moved["write_id"].(string)
	if wid == "" || project("t1") != "work" {
		t.Fatalf("move = %v", moved)
	}
	// Meanwhile the user moves t2 again by hand.
	f.ts = time.Now().UnixMilli() + 10_000
	f.put("u1", "task", "t2", map[string]any{"project_id": "home"})
	f.put("u1", "task", "t2", map[string]any{"project_id": "work"})

	// Preview changes nothing and names the skipped field.
	pre := ok(call(agent, "undo_write", map[string]any{"write_id": wid}))
	if pre["preview"] != true || project("t1") != "work" {
		t.Fatalf("preview = %v", pre)
	}
	status := map[string]string{}
	for _, it := range pre["fields"].([]any) {
		m := it.(map[string]any)
		if m["field"] == "project_id" {
			status[m["entity_id"].(string)] = m["status"].(string)
		}
	}
	if status["t1"] != "restore" || status["t2"] != "changed_since" {
		t.Fatalf("preview statuses = %v (%v)", status, pre)
	}
	// Another token cannot undo it, nor can a made-up id.
	if r := call(other, "undo_write", map[string]any{"write_id": wid, "confirm": true}); !refused(r) {
		t.Fatalf("another token undid the write: %v", r)
	}
	for _, bad := range []string{"nope", "w1.1.1.1", "w1.9.9.999999999"} {
		if r := call(agent, "undo_write", map[string]any{"write_id": bad, "confirm": true}); !refused(r) {
			t.Fatalf("%s accepted: %v", bad, r)
		}
	}
	done := ok(call(agent, "undo_write", map[string]any{"write_id": wid, "confirm": true}))
	if done["preview"] != false || done["changed"] != float64(1) || done["write_id"] == nil || project("t1") != "home" || project("t2") != "work" {
		t.Fatalf("undo = %v; t1 in %s, t2 in %s", done, project("t1"), project("t2"))
	}
	// Twice: nothing left to restore.
	if again := ok(call(agent, "undo_write", map[string]any{"write_id": wid, "confirm": true})); again["changed"] != float64(0) {
		t.Fatalf("second undo = %v", again)
	}
	// The undo is a write too: undoing it puts t1 back in Work.
	ok(call(agent, "undo_write", map[string]any{"write_id": done["write_id"], "confirm": true}))
	if project("t1") != "work" {
		t.Fatalf("redo: t1 in %s", project("t1"))
	}

	// A created task goes to the Trash.
	made := ok(call(agent, "create_tasks", map[string]any{"items": []map[string]any{{"title": "Buy paint"}}}))
	newID := made["results"].([]any)[0].(map[string]any)["id"].(string)
	ok(call(agent, "undo_write", map[string]any{"write_id": made["write_id"], "confirm": true}))
	if v, _ := f.sync.Get(t.Context(), "u1", "task", newID); !v.Deleted() {
		t.Fatalf("created task not trashed: %v", v)
	}

	// A created task someone edited since stays out of the Trash.
	made2 := ok(call(agent, "create_tasks", map[string]any{"items": []map[string]any{{"title": "Call the painter"}}}))
	id2 := made2["results"].([]any)[0].(map[string]any)["id"].(string)
	f.ts = time.Now().UnixMilli() + 20_000
	f.put("u1", "task", id2, map[string]any{"title": "Call the painter on Monday"})
	if res := ok(call(agent, "undo_write", map[string]any{"write_id": made2["write_id"], "confirm": true})); res["changed"] != float64(0) {
		t.Fatalf("edited creation undone: %v", res)
	}
	if v, _ := f.sync.Get(t.Context(), "u1", "task", id2); v.Deleted() {
		t.Fatal("a task edited since was trashed")
	}

	// Moved out of a project that is kept away since: undo would put it back there.
	f.put("u1", "project", "old", map[string]any{"name": "Old", "color": "#2563eb", "position": 3, "created_at": 1})
	f.task("u1", "t6", "Archive receipts", map[string]any{"project_id": "old"})
	out := ok(call(agent, "move_tasks", map[string]any{"ids": []string{"t6"}, "project_id": "home"}))
	if err := x.Set(t.Context(), "u1", "old", true, nil); err != nil {
		t.Fatal(err)
	}
	if r := call(agent, "undo_write", map[string]any{"write_id": out["write_id"], "confirm": true}); !refused(r) || project("t6") != "home" {
		t.Fatalf("undo into a kept-away project: %v", r)
	}

	// A project kept away since the write: refused.
	pri := ok(call(agent, "update_tasks", map[string]any{"updates": []map[string]any{{"id": "t1", "priority": 1}}}))
	if err := x.Set(t.Context(), "u1", "work", true, nil); err != nil {
		t.Fatal(err)
	}
	if r := call(agent, "undo_write", map[string]any{"write_id": pri["write_id"], "confirm": true}); !refused(r) {
		t.Fatalf("undo in a kept-away project: %v", r)
	}
	// Older than 7 days: refused.
	f.now = f.now.Add(8 * 24 * time.Hour)
	if err := x.Set(t.Context(), "u1", "work", false, nil); err != nil {
		t.Fatal(err)
	}
	if r := call(agent, "undo_write", map[string]any{"write_id": pri["write_id"]}); !refused(r) {
		t.Fatalf("old write undone: %v", r)
	}
}
