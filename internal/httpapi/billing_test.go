package httpapi

import (
	"testing"
)

// TestBillingREST (OpenSpec change billable-tasks, task 3.2): billable and
// billing_text on tasks and billable on projects are written through the
// generic op-backed fields, a wrong kind is 400 with no write, and a request
// without credentials is 401.
func TestBillingREST(t *testing.T) {
	e := newEnv(t, false)
	resp, out := e.do("POST", "/api/v1/auth/register", map[string]string{"email": "o@example.com", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Scanner"})
	e.mustStatus(resp, 201, out)
	id := out["id"].(string)
	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"billable": true, "billing_text": "Install updates\nMisc. tests"})
	e.mustStatus(resp, 200, out)
	if out["billable"] != true || out["billing_text"] != "Install updates\nMisc. tests" {
		t.Fatalf("patched = %v", out)
	}
	for _, bad := range []map[string]any{{"billable": "yes"}, {"billing_text": 3}} {
		resp, out = e.do("PATCH", "/api/v1/tasks/"+id, bad)
		e.mustStatus(resp, 400, out)
	}
	resp, out = e.do("GET", "/api/v1/tasks/"+id, nil)
	e.mustStatus(resp, 200, out)
	if out["billable"] != true || out["billing_text"] != "Install updates\nMisc. tests" {
		t.Fatalf("after refusals = %v", out)
	}

	resp, out = e.do("POST", "/api/v1/projects", map[string]any{"name": "Client A", "billable": true})
	e.mustStatus(resp, 201, out)
	if out["billable"] != true {
		t.Fatalf("project = %v", out)
	}

	// Without a session or token: 401, nothing written.
	anon := newClientFor(e)
	resp, out = anon.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"billing_text": "x"})
	e.mustStatus(resp, 401, out)
	resp, out = e.do("GET", "/api/v1/tasks/"+id, nil)
	e.mustStatus(resp, 200, out)
	if out["billing_text"] != "Install updates\nMisc. tests" {
		t.Fatalf("after 401 = %v", out)
	}
}
