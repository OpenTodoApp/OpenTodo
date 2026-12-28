package mcp

import (
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
)

// people D8: undo_write reaches a person, or a link to one, only while the
// user lets AI apps see people and that person is neither hidden nor deleted.
func TestUndoWriteOnPeople(t *testing.T) {
	for name, change := range map[string]func(f *fixture, c *agenttools.Caller){
		"switched off": func(_ *fixture, c *agenttools.Caller) { c.UserAllowsPeople = false },
		"hidden":       func(f *fixture, _ *agenttools.Caller) { f.put("u1", "person", "p", map[string]any{"private": true}) },
		"deleted":      func(f *fixture, _ *agenttools.Caller) { f.put("u1", "person", "p", map[string]any{"deleted_at": 5}) },
		"allowed":      func(*fixture, *agenttools.Caller) {},
	} {
		t.Run(name, func(t *testing.T) {
			f := newFixture(t)
			f.now = time.Now()
			f.srv = New(f.sync, Options{Tools: agenttools.New(f.sync, agenttools.Options{Now: func() time.Time { return f.now }})})
			c := agenttools.Caller{UserID: "u1", TokenID: "tk", TokenName: "Desk", Scope: "agent", OwnerAllowsWrites: true, UserAllowsWrites: true, UserAllowsPeople: true}
			call := func(tool string, a map[string]any) (map[string]any, bool) {
				t.Helper()
				res, _ := f.as(c, "tools/call", map[string]any{"name": tool, "arguments": a})["result"].(map[string]any)
				out, _ := res["structuredContent"].(map[string]any)
				return out, res == nil || res["isError"] == true
			}
			f.put("u1", "person", "p", map[string]any{"name": "Marco", "remember": "Before"})
			f.task("u1", "t", "Quote", nil)
			var writes []any
			for tool, a := range map[string]map[string]any{
				"update_person":       {"id": "p", "remember": "After"},
				"link_task_to_person": {"task_id": "t", "person_id": "p", "group": "talk"},
				"create_moment":       {"date": "2026-01-01", "person_ids": []string{"p"}},
			} {
				out, refused := call(tool, a)
				if refused || out["write_id"] == nil {
					t.Fatalf("%s = %v", tool, out)
				}
				writes = append(writes, out["write_id"])
			}
			f.ts = time.Now().UnixMilli() + 10_000
			change(f, &c)
			for _, id := range writes {
				for _, confirm := range []bool{false, true} {
					if out, refused := call("undo_write", map[string]any{"write_id": id, "confirm": confirm}); refused == (name == "allowed") {
						t.Errorf("confirm %v: refused %v, %v", confirm, refused, out)
					}
				}
			}
			want := "After"
			if name == "allowed" {
				want = "Before"
			}
			if p, _ := f.sync.Get(t.Context(), "u1", "person", "p"); p.String("remember") != want {
				t.Fatalf("remember = %q, want %q", p.String("remember"), want)
			}
		})
	}
}
