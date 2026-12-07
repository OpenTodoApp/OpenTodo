package agenttools

import (
	"encoding/json"
	"strings"
	"testing"
)

// TestNoNextActionTool (OpenSpec change loop-next-structure, task 1.4):
// update_project writes no_next_action, refuses a non-boolean, and project
// output carries it.
func TestNoNextActionTool(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	out := f.mustCall(c, "create_project", map[string]any{"name": "Family", "client_request_id": "r-family"})
	pid := out["results"].([]map[string]any)[0]["id"].(string)
	raw, _ := json.Marshal(f.mustCall(Caller{UserID: "u1", Scope: "read"}, "list_projects", nil)["projects"])
	if !strings.Contains(string(raw), `"no_next_action":false`) {
		t.Fatalf("projects = %s", raw)
	}
	f.mustCall(c, "update_project", map[string]any{"id": pid, "no_next_action": true})
	if !f.entity("u1", "project", pid).Bool("no_next_action") {
		t.Fatal("update_project did not set no_next_action")
	}
	if _, err := f.call(c, "update_project", map[string]any{"id": pid, "no_next_action": "yes"}); !isArgErr(err) {
		t.Fatalf("no_next_action yes: %v", err)
	}
	raw, _ = json.Marshal(f.mustCall(Caller{UserID: "u1", Scope: "read"}, "list_projects", nil)["projects"])
	if !strings.Contains(string(raw), `"no_next_action":true`) {
		t.Fatalf("projects = %s", raw)
	}
}
