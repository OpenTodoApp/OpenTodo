package agenttools

import (
	"encoding/json"
	"strings"
	"testing"
)

// TestBillingTools (OpenSpec change billable-tasks, task 3.3): create_tasks and
// update_tasks take billable and billing_text, a wrong kind is a tool error
// that writes nothing, and get_task reads the flag (its own or the project's)
// with the text in untrusted_text.
func TestBillingTools(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	out := f.mustCall(c, "create_tasks", map[string]any{"items": []any{map[string]any{"title": "Scanner", "billable": true, "billing_text": "Install updates"}}, "client_request_id": "r-billing"})
	id := out["results"].([]map[string]any)[0]["id"].(string)
	if e := f.entity("u1", "task", id); string(e["billable"]) != "true" || str(e, "billing_text") != "Install updates" {
		t.Fatalf("created %s %s", e["billable"], e["billing_text"])
	}
	got := f.mustCall(c, "get_task", map[string]any{"id": id})
	raw, _ := json.Marshal(got)
	if !strings.Contains(string(raw), `"billable":true`) || !strings.Contains(string(raw), `"billing_text":"Install updates"`) {
		t.Fatalf("get_task = %s", raw)
	}

	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": id, "billable": false, "billing_text": "Install updates\nMisc. tests"}}})
	if e := f.entity("u1", "task", id); string(e["billable"]) != "false" || str(e, "billing_text") != "Install updates\nMisc. tests" {
		t.Fatalf("updated %s %s", e["billable"], e["billing_text"])
	}
	for _, bad := range []map[string]any{{"billable": "yes"}, {"billing_text": 3}, {"billing_text": strings.Repeat("x", MaxBillingText+1)}} {
		bad["id"] = id
		if _, err := f.call(c, "update_tasks", map[string]any{"updates": []any{bad}}); !isArgErr(err) || !strings.Contains(err.Error(), "bill") {
			t.Fatalf("%v: %v", bad, err)
		}
	}
	if e := f.entity("u1", "task", id); string(e["billable"]) != "false" {
		t.Fatal("a refused call wrote")
	}

	// A task of a billable project is billable without its own flag.
	f.put("u1", "project", "p-client", map[string]any{"name": "Client A", "billable": true})
	f.task("u1", "t-client", "Printer", map[string]any{"project_id": "p-client"})
	got = f.mustCall(c, "get_task", map[string]any{"id": "t-client"})
	raw, _ = json.Marshal(got)
	if !strings.Contains(string(raw), `"billable":true`) || !strings.Contains(string(raw), `"billable_by_project":true`) {
		t.Fatalf("get_task of a billable project's task = %s", raw)
	}
}
