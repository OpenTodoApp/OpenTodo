package agenttools

import (
	"encoding/json"
	"strings"
	"testing"
)

// TestCompletionFieldsInMCP: update_tasks accepts release, completion_method and
// completion_note, and task reads return them.
func TestCompletionFieldsInMCP(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.task("u1", "t1", "Ship it", map[string]any{"completed_at": f.ts + 100, "completed_by": "u1"})
	got := f.mustCall(c, "get_task", map[string]any{"id": "t1"})
	raw, _ := json.Marshal(got)
	if !containsAll(string(raw), `"release":false`, `"completion_method":""`, `"completion_note":""`) {
		t.Fatalf("defaults missing: %s", raw)
	}
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{
		map[string]any{"id": "t1", "release": true, "completion_method": "不是问题", "completion_note": "重复工单"},
	}})
	got = f.mustCall(c, "get_task", map[string]any{"id": "t1"})
	raw, _ = json.Marshal(got)
	if !containsAll(string(raw), `"release":true`, `"completion_method":"不是问题"`, `"completion_note":"重复工单"`) {
		t.Fatalf("updated values missing: %s", raw)
	}
	for _, bad := range []map[string]any{{"release": "yes"}, {"completion_method": 3}, {"completion_note": 3}} {
		bad["id"] = "t1"
		if _, err := f.call(c, "update_tasks", map[string]any{"updates": []any{bad}}); !isArgErr(err) {
			t.Fatalf("%v: %v", bad, err)
		}
	}
}

func containsAll(s string, parts ...string) bool {
	for _, p := range parts {
		if !strings.Contains(s, p) {
			return false
		}
	}
	return true
}
