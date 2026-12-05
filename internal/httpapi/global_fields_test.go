package httpapi

import (
	"strings"
	"testing"
)

// Global fields (OpenSpec change global-fields): a workspace field of the
// workspace "*" applies to every project of the person, in every workspace.
func TestGlobalFields(t *testing.T) {
	se := newShareEnv(t)
	alice, bob := se.alice, se.bob
	def := defaultWorkspaceID(t, alice)
	work := createWorkspace(alice, "Work")
	post := func(c *env, path string, body map[string]any, status int) map[string]any {
		t.Helper()
		resp, out := c.do("POST", path, body)
		c.mustStatus(resp, status, out)
		return out
	}
	kitchen := post(alice, "/api/v1/projects", map[string]any{"name": "Kitchen"}, 201)["id"].(string)
	office := post(alice, "/api/v1/projects", map[string]any{"name": "Office", "workspace_id": work}, 201)["id"].(string)
	post(alice, "/api/v1/fields", map[string]any{"name": "Size", "type": "number", "project_id": office}, 201)
	post(alice, "/api/v1/fields", map[string]any{"name": "Client", "type": "text", "workspace_id": def}, 201)

	// Scenario "Create a global field via the API".
	billable := post(alice, "/api/v1/fields", map[string]any{"name": "Billable", "type": "checkbox", "workspace_id": "*"}, 201)
	if billable["workspace_id"] != "*" || (billable["project_id"] != nil && billable["project_id"] != "") {
		t.Fatalf("global field = %v", billable)
	}
	billableID := billable["id"].(string)

	for i, c := range []struct {
		body map[string]any
		want string
	}{
		{map[string]any{"name": "X", "type": "text", "workspace_id": "*", "project_id": kitchen}, "not both"},
		{map[string]any{"name": "client", "type": "text", "workspace_id": "*"}, `workspace "Personal" already has a field named "Client"`},
		{map[string]any{"name": "size", "type": "text", "workspace_id": "*"}, `project "Office" already has a field named "Size"`},
		{map[string]any{"name": "billable", "type": "text", "workspace_id": "*"}, "already a field of every project"},
		{map[string]any{"name": "BILLABLE", "type": "text", "project_id": kitchen}, "already a field of every project"},
		{map[string]any{"name": "Billable", "type": "text", "workspace_id": work}, "already a field of every project"},
	} {
		resp, out := alice.do("POST", "/api/v1/fields", c.body)
		alice.mustStatus(resp, 400, out)
		if errCode(out) != "invalid_input" || !strings.Contains(out["error"].(map[string]any)["message"].(string), c.want) {
			t.Fatalf("case %d: %v, want %q", i, out, c.want)
		}
	}

	// A task of every project, in every workspace, takes a value.
	for _, pid := range []string{kitchen, office} {
		task := post(alice, "/api/v1/tasks", map[string]any{"title": "T", "project_id": pid}, 201)["id"].(string)
		resp, out := alice.do("PATCH", "/api/v1/tasks/"+task, map[string]any{"fields": map[string]any{billableID: true}})
		alice.mustStatus(resp, 200, out)
	}
	// workspace_id never changes; a rename keeps the rules.
	resp, out := alice.do("PATCH", "/api/v1/fields/"+billableID, map[string]any{"workspace_id": work})
	alice.mustStatus(resp, 400, out)
	resp, out = alice.do("PATCH", "/api/v1/fields/"+billableID, map[string]any{"name": "Client"})
	alice.mustStatus(resp, 400, out)
	resp, out = alice.do("PATCH", "/api/v1/fields/"+billableID, map[string]any{"name": "Invoiced"})
	alice.mustStatus(resp, 200, out)

	// Scenario "A project someone else shared": Bob's global field does not apply
	// to Alice's Garden, and Bob does not see Alice's global field.
	garden := post(alice, "/api/v1/projects", map[string]any{"name": "Garden"}, 201)["id"].(string)
	addByEmail(alice, bob, "/api/v1/projects/"+garden+"/members", "bob@example.com", "editor")
	hours := post(bob, "/api/v1/fields", map[string]any{"name": "Hours", "type": "number", "workspace_id": "*"}, 201)["id"].(string)
	weed := post(bob, "/api/v1/tasks", map[string]any{"title": "Weed", "project_id": garden}, 201)["id"].(string)
	resp, out = bob.do("PATCH", "/api/v1/tasks/"+weed, map[string]any{"fields": map[string]any{hours: 2}})
	bob.mustStatus(resp, 400, out)
	resp, out = bob.do("GET", "/api/v1/fields", nil)
	bob.mustStatus(resp, 200, out)
	for _, f := range out["fields"].([]any) {
		if f.(map[string]any)["id"] == billableID {
			t.Fatalf("bob sees %v", out)
		}
	}

	// Scenario "A token limited to a workspace": it reads the global field and cannot change it.
	resp, out = alice.do("POST", "/api/v1/tokens", map[string]any{"name": "Work", "scope": "full", "workspaces": []string{work}})
	alice.mustStatus(resp, 201, out)
	secret := out["secret"].(string)
	c := alice.bearerClient()
	resp, out = c.do("GET", "/api/v1/fields", nil, bearer(secret)...)
	alice.mustStatus(resp, 200, out)
	seen := false
	for _, f := range out["fields"].([]any) {
		seen = seen || f.(map[string]any)["id"] == billableID
	}
	if !seen {
		t.Fatalf("token lists %v", out)
	}
	resp, out = c.do("PATCH", "/api/v1/fields/"+billableID, map[string]any{"name": "Paid"}, bearer(secret)...)
	if resp.StatusCode == 200 || errCode(out) != "token_restricted" {
		t.Fatalf("token rename = %d %v", resp.StatusCode, out)
	}
	resp, out = c.do("POST", "/api/v1/fields", map[string]any{"name": "Paid", "type": "checkbox", "workspace_id": "*"}, bearer(secret)...)
	if resp.StatusCode == 201 || errCode(out) != "token_restricted" {
		t.Fatalf("token create = %d %v", resp.StatusCode, out)
	}

	// Scenario "Unauthenticated request".
	anon := newClientAt(alice, "10.9.9.7")
	resp, out = anon.do("POST", "/api/v1/fields", map[string]any{"name": "X", "type": "text", "workspace_id": "*"})
	anon.mustStatus(resp, 401, out)
}

// Scenario "Limit across every project": the global fields count on every project.
func TestGlobalFieldsLimit(t *testing.T) {
	e := ownerEnv(t)
	resp, out := e.do("POST", "/api/v1/projects", map[string]any{"name": "Kitchen"})
	e.mustStatus(resp, 201, out)
	pid := out["id"].(string)
	for i := range 29 {
		resp, out = e.do("POST", "/api/v1/fields", map[string]any{"name": "F" + string(rune('A'+i)), "type": "text", "project_id": pid})
		e.mustStatus(resp, 201, out)
	}
	resp, out = e.do("POST", "/api/v1/fields", map[string]any{"name": "Last", "type": "text", "workspace_id": "*"})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/fields", map[string]any{"name": "More", "type": "text", "workspace_id": "*"})
	e.mustStatus(resp, 400, out)
	if !strings.Contains(out["error"].(map[string]any)["message"].(string), `project "Kitchen" would have more than 30`) {
		t.Fatalf("limit = %v", out)
	}
}
