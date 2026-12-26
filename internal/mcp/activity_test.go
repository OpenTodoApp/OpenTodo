package mcp

import (
	"context"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
)

// list_activity (OpenSpec change mcp-activity-changes, #3561).
func TestListActivity(t *testing.T) {
	f := newFixture(t)
	x := agenttools.NewExclusions(f.sync.DB())
	f.srv = New(f.sync, Options{Tools: agenttools.New(f.sync, agenttools.Options{Now: func() time.Time { return f.now }, Exclusions: x})})
	f.ts = time.Date(2026, 1, 5, 9, 0, 0, 0, time.UTC).UnixMilli()
	f.put("u1", "project", "p1", map[string]any{"name": "Home", "color": "#2563eb", "position": 1, "created_at": 1})
	f.put("u1", "project", "hidden", map[string]any{"name": "Private", "color": "#2563eb", "position": 2, "created_at": 1})
	if err := x.Set(context.Background(), "u1", "hidden", true, nil); err != nil {
		t.Fatal(err)
	}
	f.task("u1", "t0", "Old one", map[string]any{"project_id": "p1"})
	f.ts = time.Date(2026, 3, 9, 8, 0, 0, 0, time.UTC).UnixMilli()
	f.task("u1", "t1", "Write report", map[string]any{"project_id": "p1"})
	f.ts += 60_000
	f.put("u1", "task", "t1", map[string]any{"title": "Write the report"})
	f.ts += 60_000
	f.task("u1", "t3", "Secret", map[string]any{"project_id": "hidden"})
	f.ts += 60_000
	f.task("u1", "t2", "enc:v1:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", nil)

	f.task("u2", "theirs", "Another account's task", nil)

	res := f.tool("u1", "list_activity", map[string]any{"since": "2026-03-01", "timezone": "Europe/Rome"})
	events := res["events"].([]any)
	if len(events) != 3 || res["next_cursor"] != nil || res["_notice"] == nil {
		t.Fatalf("since: %v", res)
	}
	newest, edit, created := events[0].(map[string]any), events[1].(map[string]any), events[2].(map[string]any)
	if newest["task_id"] != "t2" || newest["kind"] != "created" || ut(newest)["task"] != e2ee.Placeholder || ut(newest)["project"] != "Inbox" || newest["project_id"] != nil {
		t.Fatalf("encrypted inbox task: %v", newest)
	}
	ch := ut(edit)["changes"].([]any)
	if edit["task_id"] != "t1" || edit["kind"] != "edited" || edit["by_you"] != true || ut(edit)["by"] != "you" || ut(edit)["project"] != "Home" || len(ch) != 1 {
		t.Fatalf("edit: %v", edit)
	}
	if c := ch[0].(map[string]any); c["field"] != "title" || c["from"] != "Write report" || c["to"] != "Write the report" {
		t.Fatalf("change: %v", c)
	}
	if created["task_id"] != "t1" || created["kind"] != "created" || created["category"] != "created" {
		t.Fatalf("created: %v", created)
	}
	// Everything, old events included, never shows the kept-away project.
	all := f.tool("u1", "list_activity", nil)["events"].([]any)
	for _, e := range all {
		if id := e.(map[string]any)["task_id"]; id == "t3" || id == "theirs" || e.(map[string]any)["entity_id"] == "hidden" {
			t.Fatalf("kept-away project leaked: %v", e)
		}
	}
	if len(all) < 4 {
		t.Fatalf("all: %v", all)
	}
	if n := len(f.tool("u1", "list_activity", map[string]any{"since": "2026-03-01", "kinds": []string{"other"}})["events"].([]any)); n != 1 {
		t.Fatalf("kinds other = %d", n)
	}
	if n := len(f.tool("u1", "list_activity", map[string]any{"since": "2026-03-01", "by": "others"})["events"].([]any)); n != 0 {
		t.Fatalf("by others = %d", n)
	}
	if n := len(f.tool("u1", "list_activity", map[string]any{"project_id": "inbox"})["events"].([]any)); n != 1 {
		t.Fatalf("inbox = %d", n)
	}
	if n := len(f.tool("u1", "list_activity", map[string]any{"until": "2026-03-08"})["events"].([]any)); n == 0 || n == len(all) {
		t.Fatalf("until = %d of %d", n, len(all))
	}
	p1 := f.tool("u1", "list_activity", map[string]any{"since": "2026-03-01", "limit": 2})
	if len(p1["events"].([]any)) != 2 || p1["next_cursor"] == nil {
		t.Fatalf("page 1: %v", p1)
	}
	p2 := f.tool("u1", "list_activity", map[string]any{"since": "2026-03-01", "limit": 2, "cursor": p1["next_cursor"]})
	if e := p2["events"].([]any); len(e) != 1 || e[0].(map[string]any)["kind"] != "created" || e[0].(map[string]any)["task_id"] != "t1" {
		t.Fatalf("page 2: %v", p2)
	}
	// A kept-away project reads as unknown; a bad argument is refused.
	for _, a := range []map[string]any{{"project_id": "hidden"}, {"since": "yesterday"}, {"kinds": []string{"finished"}}, {"since": "2026-03-02", "until": "2026-03-01"}, {"cursor": "nope"}} {
		r := f.call("u1", "tools/call", map[string]any{"name": "list_activity", "arguments": a})
		if res, _ := r["result"].(map[string]any); r["error"] == nil && res["isError"] != true {
			t.Fatalf("%v accepted: %v", a, r)
		}
	}
}
