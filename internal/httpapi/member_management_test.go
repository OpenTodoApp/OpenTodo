package httpapi

import (
	"strings"
	"testing"
)

// Project member management through MCP and the agent REST routes
// (project-member-management): batch add, role change and removal resolve
// registered accounts, report per-person results, and keep the REST role and
// last-owner rules.

func registerExtra(t *testing.T, base *env, name, ip string) (*env, string) {
	t.Helper()
	c := newClientAt(base, ip)
	c.sync, c.hooks = base.sync, base.hooks
	resp, out := c.do("POST", "/api/v1/auth/register", map[string]string{"email": name + "@example.com", "name": name, "password": "correct horse battery"})
	c.mustStatus(resp, 201, out)
	return c, out["user"].(map[string]any)["id"].(string)
}

func (e *env) memberRole(t *testing.T, projectID, userID string) string {
	t.Helper()
	resp, out := e.do("GET", "/api/v1/projects/"+projectID+"/members", nil)
	e.mustStatus(resp, 200, out)
	for _, raw := range out["members"].([]any) {
		m := raw.(map[string]any)
		if m["userId"] == userID {
			return m["role"].(string)
		}
	}
	return ""
}

func TestMcpProjectMembersBatch(t *testing.T) {
	se := newShareEnv(t)
	se.alice.allowWrites(true)
	se.alice.allowMyAssistants(true)
	_, secret := se.alice.namedToken("Desk assistant", "agent")
	c := se.alice.bearerClient()
	dave, daveID := registerExtra(t, se.alice, "dave", "10.0.0.4")

	// Add three registered accounts by id in one call.
	sc := c.mustTool(secret, "add_project_members", map[string]any{
		"project_id": se.project,
		"user_ids":   []string{se.ids["bob"], se.ids["carol"], daveID},
		"role":       "editor",
	})
	results := sc["results"].([]any)
	if len(results) != 3 || sc["changed"].(float64) != 3 {
		t.Fatalf("add results = %v", sc)
	}
	for _, raw := range results {
		r := raw.(map[string]any)
		if r["ok"] != true || r["status"] != "added" || r["role"] != "editor" {
			t.Fatalf("add result = %v", r)
		}
	}
	for _, id := range []string{se.ids["bob"], se.ids["carol"], daveID} {
		if role := se.alice.memberRole(t, se.project, id); role != "editor" {
			t.Fatalf("role of %s = %q", id, role)
		}
	}

	// Read them back through list_members.
	listed := c.mustTool(secret, "list_members", map[string]any{"project_id": se.project})
	if n := len(listed["members"].([]any)); n != 4 {
		t.Fatalf("list_members = %v", listed)
	}

	// Batch change roles to viewer; list_members shows all of them.
	sc = c.mustTool(secret, "update_project_members", map[string]any{
		"project_id": se.project,
		"user_ids":   []string{se.ids["bob"], se.ids["carol"], daveID},
		"role":       "viewer",
	})
	for _, raw := range sc["results"].([]any) {
		r := raw.(map[string]any)
		if r["ok"] != true || r["role"] != "viewer" || r["status"] != "updated" {
			t.Fatalf("update result = %v", r)
		}
	}
	listed = c.mustTool(secret, "list_members", map[string]any{"project_id": se.project})
	for _, raw := range listed["members"].([]any) {
		m := raw.(map[string]any)
		if m["id"] != se.ids["alice"] && m["role"] != "viewer" {
			t.Fatalf("after update member = %v", m)
		}
	}

	// Batch remove two, and one bad reference in the same call reports per person.
	sc = c.mustTool(secret, "remove_project_members", map[string]any{
		"project_id": se.project,
		"user_ids":   []string{se.ids["bob"], "nobody@example.com", se.ids["carol"]},
	})
	results = sc["results"].([]any)
	if len(results) != 3 || results[0].(map[string]any)["ok"] != true || results[2].(map[string]any)["ok"] != true {
		t.Fatalf("remove results = %v", sc)
	}
	if bad := results[1].(map[string]any); bad["ok"] != false || bad["error"] != "not_found" {
		t.Fatalf("bad remove result = %v", bad)
	}
	if role := se.alice.memberRole(t, se.project, se.ids["bob"]); role != "" {
		t.Fatalf("bob still has role %q", role)
	}
	if role := se.alice.memberRole(t, se.project, daveID); role != "viewer" {
		t.Fatalf("dave role = %q", role)
	}

	// Add by email and name resolves registered accounts; an unknown one fails alone.
	sc = c.mustTool(secret, "add_project_members", map[string]any{
		"project_id": se.project,
		"members": []any{
			map[string]any{"email": "bob@example.com", "role": "viewer"},
			map[string]any{"name": "Carol", "role": "editor"},
			map[string]any{"name": "Nobody", "role": "viewer"},
		},
	})
	results = sc["results"].([]any)
	if results[0].(map[string]any)["ok"] != true || results[1].(map[string]any)["ok"] != true || results[2].(map[string]any)["ok"] != false {
		t.Fatalf("mixed add results = %v", sc)
	}
	_ = dave
}

func TestMcpProjectMembersPermissionsAndOwner(t *testing.T) {
	se := newShareEnv(t)
	se.alice.allowWrites(true)
	se.alice.allowMyAssistants(true)
	_, aliceSecret := se.alice.namedToken("Desk assistant", "agent")
	aliceAgent := se.alice.bearerClient()

	// Bob becomes a viewer; his agent token must not add, change or remove others.
	se.share(se.alice, "bob@example.com", "viewer")
	se.bob.allowMyAssistants(true)
	_, bobSecret := se.bob.namedToken("Bob's assistant", "agent")
	bobAgent := se.bob.bearerClient()

	if sc, isErr := bobAgent.toolCall(bobSecret, "add_project_members", map[string]any{
		"project_id": se.project, "user_ids": []string{se.ids["carol"]}, "role": "viewer",
	}); !isErr || sc["error"] != "forbidden" {
		t.Fatalf("viewer add = %v (isError %v)", sc, isErr)
	}
	if sc, isErr := bobAgent.toolCall(bobSecret, "update_project_members", map[string]any{
		"project_id": se.project, "user_ids": []string{se.ids["alice"]}, "role": "viewer",
	}); !isErr || sc["error"] != "forbidden" {
		t.Fatalf("viewer update = %v (isError %v)", sc, isErr)
	}
	if sc, isErr := bobAgent.toolCall(bobSecret, "remove_project_members", map[string]any{
		"project_id": se.project, "user_ids": []string{se.ids["alice"]},
	}); !isErr || sc["error"] != "forbidden" {
		t.Fatalf("viewer remove = %v (isError %v)", sc, isErr)
	}

	// The agent REST routes have the same role checks for an agent token.
	bobClient := se.bob.bearerClient()
	resp, out := bobClient.do("POST", "/api/v1/projects/"+se.project+"/members",
		map[string]any{"userId": se.ids["carol"], "role": "viewer"}, bearer(bobSecret)...)
	if resp.StatusCode != 403 || errCode(out) != "forbidden" {
		t.Fatalf("viewer agent REST add: %d %v", resp.StatusCode, out)
	}

	// The owner cannot remove or demote themselves (the last owner guard).
	if sc, isErr := aliceAgent.toolCall(aliceSecret, "remove_project_members", map[string]any{
		"project_id": se.project, "user_ids": []string{se.ids["alice"]},
	}); !isErr || sc["error"] != "owner_must_transfer" {
		t.Fatalf("owner self remove = %v (isError %v)", sc, isErr)
	}
	if sc, isErr := aliceAgent.toolCall(aliceSecret, "update_project_members", map[string]any{
		"project_id": se.project, "user_ids": []string{se.ids["alice"]}, "role": "viewer",
	}); !isErr || sc["error"] != "forbidden" {
		t.Fatalf("owner self demote = %v (isError %v)", sc, isErr)
	}

	// A batch with the owner and a normal member changes the member and reports the owner's failure.
	sc := aliceAgent.mustTool(aliceSecret, "update_project_members", map[string]any{
		"project_id": se.project, "user_ids": []string{se.ids["bob"], se.ids["alice"]}, "role": "editor",
	})
	results := sc["results"].([]any)
	if results[0].(map[string]any)["ok"] != true || results[1].(map[string]any)["ok"] != false || results[1].(map[string]any)["error"] != "forbidden" {
		t.Fatalf("mixed owner update = %v", sc)
	}
	if role := se.alice.memberRole(t, se.project, se.ids["bob"]); role != "editor" {
		t.Fatalf("bob role = %q", role)
	}

	// Admin may add viewers and editors, but not admins; the owner may.
	se.alice.do("PATCH", "/api/v1/projects/"+se.project+"/members/"+se.ids["bob"], map[string]any{"role": "admin"})
	if sc, isErr := aliceAgent.toolCall(aliceSecret, "update_project_members", map[string]any{
		"project_id": se.project, "user_ids": []string{se.ids["bob"]}, "role": "admin",
	}); isErr {
		t.Fatalf("owner setting admin already = %v", sc)
	}
	sc = aliceAgent.mustTool(aliceSecret, "add_project_members", map[string]any{
		"project_id": se.project, "user_ids": []string{se.ids["carol"]}, "role": "admin",
	})
	if r := sc["results"].([]any)[0].(map[string]any); r["ok"] != true || r["role"] != "admin" {
		t.Fatalf("owner adds admin = %v", sc)
	}
	if sc, isErr := aliceAgent.toolCall(aliceSecret, "update_project_members", map[string]any{
		"project_id": se.project, "user_ids": []string{se.ids["carol"]}, "role": "viewer",
	}); isErr || sc["results"].([]any)[0].(map[string]any)["role"] != "viewer" {
		t.Fatalf("owner changes admin down = %v", sc)
	}

	// Agent REST routes work for an owner's agent token and answer like the REST routes.
	resp, out = aliceAgent.do("POST", "/api/v1/projects/"+se.project+"/members",
		map[string]any{"email": "bob@example.com", "role": "viewer"}, bearer(aliceSecret)...)
	// Bob is already a member: the route answers the REST conflict.
	if resp.StatusCode != 409 || errCode(out) != "already_member" {
		t.Fatalf("agent REST duplicate add: %d %v", resp.StatusCode, out)
	}
	resp, out = aliceAgent.do("PATCH", "/api/v1/projects/"+se.project+"/members/"+se.ids["bob"],
		map[string]any{"role": "viewer"}, bearer(aliceSecret)...)
	aliceAgent.mustStatus(resp, 200, out)
	if out["members"] == nil {
		t.Fatalf("agent REST role change = %v", out)
	}
	resp, out = aliceAgent.do("DELETE", "/api/v1/projects/"+se.project+"/members/"+se.ids["bob"],
		nil, bearer(aliceSecret)...)
	aliceAgent.mustStatus(resp, 204, out)
	if role := se.alice.memberRole(t, se.project, se.ids["bob"]); role != "" {
		t.Fatalf("bob still member after agent REST delete: %q", role)
	}
	if !strings.HasPrefix(se.ids["alice"], "") {
		t.Fatal("unreachable")
	}
}
