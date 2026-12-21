package httpapi

import (
	"net/http"
	"testing"
)

// An agent token may attach a link to a task and remove the attachment; the
// routes are not MCP tools and run the regular handlers after the switches.
func TestAgentRestAttachmentRoutes(t *testing.T) {
	e, _, secret, c := agentReady(t)
	resp, out := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Task with a picture"})
	e.mustStatus(resp, 201, out)
	task := out["id"].(string)

	resp, out = c.do("POST", "/api/v1/tasks/"+task+"/attachments",
		map[string]any{"url": "https://example.com/a.png", "name": "a.png"}, bearer(secret)...)
	e.mustStatus(resp, 201, out)
	id, _ := out["id"].(string)
	if id == "" || out["name"] != "a.png" {
		t.Fatalf("attachment = %v", out)
	}
	var n int
	if err := e.db.QueryRow(`SELECT COUNT(*) FROM audit_events WHERE name = 'agent.write' AND details LIKE '%upload_attachment%'`).Scan(&n); err != nil || n == 0 {
		t.Fatalf("agent.write audit: %d, %v", n, err)
	}

	resp, out = c.do("DELETE", "/api/v1/attachments/"+id, nil, bearer(secret)...)
	e.mustStatus(resp, http.StatusNoContent, out)

	// With the user's switch off both routes stay refused.
	e.allowMyAssistants(false)
	resp, out = c.do("POST", "/api/v1/tasks/"+task+"/attachments",
		map[string]any{"url": "https://example.com/b.png"}, bearer(secret)...)
	if resp.StatusCode != http.StatusForbidden || errCode(out) != "writes_disabled_by_user" {
		t.Fatalf("switch off: %d %v", resp.StatusCode, out)
	}
}

// An agent token may delete an empty project or section; a project with
// sections or tasks, or a section with tasks, answers 409 not_empty.
func TestAgentRestEmptyDeleteRoutes(t *testing.T) {
	e, _, secret, c := agentReady(t)
	resp, out := c.do("POST", "/api/v1/projects", map[string]any{"name": "Temp project"}, bearer(secret)...)
	e.mustStatus(resp, 201, out)
	pid := out["id"].(string)
	resp, out = c.do("POST", "/api/v1/sections", map[string]any{"name": "Temp section", "project_id": pid}, bearer(secret)...)
	e.mustStatus(resp, 201, out)
	sid := out["id"].(string)
	resp, out = c.do("POST", "/api/v1/tasks", map[string]any{"title": "Temp task", "project_id": pid, "section_id": sid}, bearer(secret)...)
	e.mustStatus(resp, 201, out)
	tid := out["id"].(string)

	resp, out = c.do("DELETE", "/api/v1/projects/"+pid, nil, bearer(secret)...)
	if resp.StatusCode != http.StatusConflict || errCode(out) != "not_empty" {
		t.Fatalf("project with children: %d %v", resp.StatusCode, out)
	}
	resp, out = c.do("DELETE", "/api/v1/sections/"+sid, nil, bearer(secret)...)
	if resp.StatusCode != http.StatusConflict || errCode(out) != "not_empty" {
		t.Fatalf("section with tasks: %d %v", resp.StatusCode, out)
	}

	resp, out = c.do("DELETE", "/api/v1/tasks/"+tid, nil, bearer(secret)...)
	e.mustStatus(resp, http.StatusNoContent, out)
	resp, out = c.do("DELETE", "/api/v1/sections/"+sid, nil, bearer(secret)...)
	e.mustStatus(resp, http.StatusNoContent, out)
	resp, out = c.do("DELETE", "/api/v1/projects/"+pid, nil, bearer(secret)...)
	e.mustStatus(resp, http.StatusNoContent, out)

	// Missing objects reach the regular handler: 404, not insufficient_scope.
	resp, out = c.do("DELETE", "/api/v1/sections/00000000-0000-4000-8000-000000000000", nil, bearer(secret)...)
	if resp.StatusCode != http.StatusNotFound {
		t.Fatalf("missing section: %d %v", resp.StatusCode, out)
	}
	var n int
	if err := e.db.QueryRow(`SELECT COUNT(*) FROM audit_events WHERE name = 'agent.write' AND details LIKE '%delete_section%'`).Scan(&n); err != nil || n == 0 {
		t.Fatalf("agent.write audit: %d, %v", n, err)
	}
}
