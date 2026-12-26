package mcp

import (
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
)

// list_views, create_view and update_view (OpenSpec change mcp-views, #3283).
func TestViewTools(t *testing.T) {
	f := newFixture(t)
	agent := agenttools.Caller{UserID: "u1", TokenID: "tk", TokenName: "Desk", Scope: "agent", OwnerAllowsWrites: true, UserAllowsWrites: true}
	reader := agenttools.Caller{UserID: "u1", TokenID: "rd", Scope: "read"}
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
	// "This week": an urgent work view, made by the assistant.
	created := ok(call(agent, "create_view", map[string]any{"name": "Urgent work", "query": "p1 & @work", "pinned": true, "layout": "board", "group_by": "priority"}))
	id := created["results"].([]any)[0].(map[string]any)["id"].(string)
	v, err := f.sync.Get(t.Context(), "u1", "view", id)
	if err != nil || v == nil || v.String("query") != "p1 & @work" || !v.Bool("pinned") || v.String("kind") != "list" || v.String("layout") != "board" || v.String("sort_by") != "due" {
		t.Fatalf("stored view = %v, %v", v, err)
	}
	list := ok(call(reader, "list_views", nil))["views"].([]any)
	if len(list) != 1 || ut(list[0].(map[string]any))["name"] != "Urgent work" || list[0].(map[string]any)["group_by"] != "priority" {
		t.Fatalf("list_views = %v", list)
	}
	upd := ok(call(agent, "update_view", map[string]any{"id": id, "query": "p1 & @work & due <= next week", "pinned": false}))
	if upd["changed"] != float64(1) {
		t.Fatalf("update = %v", upd)
	}
	if v, _ = f.sync.Get(t.Context(), "u1", "view", id); v.String("query") != "p1 & @work & due <= next week" || v.Bool("pinned") {
		t.Fatalf("updated view = %v", v)
	}
	if same := ok(call(agent, "update_view", map[string]any{"id": id, "pinned": false})); same["changed"] != float64(0) {
		t.Fatalf("unchanged = %v", same)
	}
	// Refusals: a query that does not parse, an option outside the set, a
	// dashboard, another account's view, a read token.
	f.put("u1", "view", "dash", map[string]any{"name": "Home", "query": "", "kind": "dashboard", "panels": []string{id}, "created_at": 1})
	f.put("u2", "view", "theirs", map[string]any{"name": "Theirs", "query": "p1", "created_at": 1})
	for _, c := range []struct {
		name string
		a    map[string]any
	}{
		{"create_view", map[string]any{"name": "Broken", "query": "p1 & (("}},
		{"create_view", map[string]any{"name": "Bad", "query": "p1", "group_by": "colour"}},
		{"create_view", map[string]any{"name": "Rule", "query": "p1", "on_drop": map[string]any{"priority": 1}}},
		{"update_view", map[string]any{"id": "dash", "name": "Renamed"}},
		{"update_view", map[string]any{"id": "theirs", "name": "Mine now"}},
		{"update_view", map[string]any{"id": id}},
	} {
		r := call(agent, c.name, c.a)
		if res, _ := r["result"].(map[string]any); r["error"] == nil && res["isError"] != true {
			t.Fatalf("%s(%v) accepted: %v", c.name, c.a, r)
		}
	}
	if r := call(reader, "create_view", map[string]any{"name": "X", "query": "p1"}); toolError(r) == "" && r["error"] == nil {
		t.Fatalf("read token wrote a view: %v", r)
	}
	if v, _ := f.sync.Get(t.Context(), "u2", "view", "theirs"); v.String("name") != "Theirs" {
		t.Fatalf("another account's view changed: %v", v)
	}
	if list := ok(call(reader, "list_views", nil))["views"].([]any); len(list) != 2 {
		t.Fatalf("list_views shows %d views, want the user's two", len(list))
	}
}
