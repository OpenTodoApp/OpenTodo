package mcp

import (
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
)

// agent-note-comments: undo_write takes back a resolve, and the kept-away
// check of an undo follows a note comment to its note's project.
func TestUndoResolveNoteThread(t *testing.T) {
	f := newFixture(t)
	x := agenttools.NewExclusions(f.sync.DB())
	f.srv = New(f.sync, Options{Tools: agenttools.New(f.sync, agenttools.Options{Now: func() time.Time { return f.now }, Exclusions: x})})
	f.now = time.Now()
	agent := agenttools.Caller{UserID: "u1", TokenID: "tk", TokenName: "Desk", Scope: "agent", OwnerAllowsWrites: true, UserAllowsWrites: true}
	call := func(name string, a map[string]any) map[string]any {
		t.Helper()
		r := f.as(agent, "tools/call", map[string]any{"name": name, "arguments": a})
		res, _ := r["result"].(map[string]any)
		if res == nil {
			t.Fatalf("%s: %v", name, r)
		}
		return res
	}
	f.put("u1", "project", "p", map[string]any{"name": "Launch", "color": "#2563eb", "position": 1, "created_at": 1})
	f.put("u1", "note", "n1", map[string]any{"title": "Pitch", "description": "We kindly request", "project_id": "p", "labels": []string{}, "created_at": 1})
	f.put("u1", "comment", "c1", map[string]any{"note_id": "n1", "author_id": "u1", "body": "too formal", "parent_id": nil, "mentions": []string{},
		"anchor": `{"quote":"We kindly request","before":"","after":""}`, "created_at": 2})
	resolved := func() bool {
		c, _ := f.sync.Get(t.Context(), "u1", "comment", "c1")
		return c.Number("resolved_at") > 0
	}
	res := call("resolve_note_threads", map[string]any{"ids": []string{"c1"}})
	wid, _ := res["structuredContent"].(map[string]any)["write_id"].(string)
	if res["isError"] == true || wid == "" || !resolved() {
		t.Fatalf("resolve = %v", res)
	}
	if err := x.Set(t.Context(), "u1", "p", true, nil); err != nil {
		t.Fatal(err)
	}
	if r := call("undo_write", map[string]any{"write_id": wid, "confirm": true}); r["isError"] != true || !resolved() {
		t.Fatalf("undo in a kept-away project = %v", r)
	}
	if err := x.Set(t.Context(), "u1", "p", false, nil); err != nil {
		t.Fatal(err)
	}
	if r := call("undo_write", map[string]any{"write_id": wid, "confirm": true}); r["isError"] == true || resolved() {
		t.Fatalf("undo = %v", r)
	}
}
