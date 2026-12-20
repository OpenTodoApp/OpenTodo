package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestAgentAccountRoutes(t *testing.T) {
	e := ownerEnv(t)
	other, _ := e.joinAs("other@example.com")
	anon := newClientAt(e, "10.9.9.9")

	// Unauthenticated request -> 401.
	anon.expect("GET", "/api/v1/agents", nil, http.StatusUnauthorized, "unauthorized")

	// Empty name -> 400.
	e.expect("POST", "/api/v1/agents", map[string]any{"name": ""}, http.StatusBadRequest, "invalid_input")

	// Create agent account.
	created := e.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")
	id, _ := created["id"].(string)
	kind, _ := created["kind"].(string)
	if id == "" || kind != "agent" {
		t.Fatalf("unexpected created agent: %+v", created)
	}

	// Another human cannot rename it -> 404.
	other.expect("PATCH", "/api/v1/agents/"+id, map[string]any{"name": "Hijack"}, http.StatusNotFound, "not_found")

	// Mint token with wrong scope -> 400.
	e.expect("POST", "/api/v1/agents/"+id+"/tokens", map[string]any{"name": "bad", "scope": "full"}, http.StatusBadRequest, "invalid_input")

	// Mint valid agent token.
	tokRes := e.expect("POST", "/api/v1/agents/"+id+"/tokens", map[string]any{"name": "Runner"}, http.StatusCreated, "")
	secret, _ := tokRes["secret"].(string)
	if secret == "" {
		t.Fatalf("expected secret in response: %+v", tokRes)
	}

	// Agent token cannot call /api/v1/agents -> 403 insufficient_scope.
	req, _ := http.NewRequest("GET", "/api/v1/agents", nil)
	req.Header.Set("Authorization", "Bearer "+secret)
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("agent token GET /api/v1/agents = %d, want 403", rec.Code)
	}

	// Disable, reactivate, and delete agent.
	e.expect("POST", "/api/v1/agents/"+id+"/disable", nil, http.StatusOK, "")
	e.expect("POST", "/api/v1/agents/"+id+"/reactivate", nil, http.StatusOK, "")
	e.expect("DELETE", "/api/v1/agents/"+id, nil, http.StatusNoContent, "")
}

// An agent account is added to a project of its owner by id, at once, and its
// token then reads and changes that project's tasks (agent-accounts).
func TestOwnAgentJoinsAProjectAndWorksInIt(t *testing.T) {
	e := ownerEnv(t)
	other, _ := e.joinAs("other@example.com")
	created := e.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")
	agentID := created["id"].(string)
	secret := e.expect("POST", "/api/v1/agents/"+agentID+"/tokens", map[string]any{"name": "Runner"}, http.StatusCreated, "")["secret"].(string)
	resp, out := e.do("POST", "/api/v1/projects", map[string]any{"name": "Home"})
	e.mustStatus(resp, 201, out)
	project := out["id"].(string)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Water the plants", "project_id": project})
	e.mustStatus(resp, 201, out)
	task := out["id"].(string)

	bearer := func(method, path string, body any) (*http.Response, map[string]any) {
		return e.bearerClient().do(method, path, body, "Authorization", "Bearer "+secret)
	}
	if _, out := bearer("GET", "/api/v1/tasks", nil); len(out["tasks"].([]any)) != 0 {
		t.Fatalf("an agent outside every project sees tasks: %v", out)
	}

	// Someone else cannot add the agent by id, nor list where it works.
	resp, out = other.do("POST", "/api/v1/projects", map[string]any{"name": "Theirs"})
	other.mustStatus(resp, 201, out)
	other.expect("POST", "/api/v1/projects/"+out["id"].(string)+"/members", map[string]any{"userId": agentID, "role": "editor"}, http.StatusNotFound, "user_not_found")
	other.expect("GET", "/api/v1/agents/"+agentID+"/projects", nil, http.StatusNotFound, "not_found")

	// Its owner adds it at once, without an invitation.
	e.expect("POST", "/api/v1/projects/"+project+"/members", map[string]any{"userId": agentID, "role": "editor"}, http.StatusCreated, "")
	list := e.expect("GET", "/api/v1/agents/"+agentID+"/projects", nil, http.StatusOK, "")["projects"].([]any)
	if len(list) != 1 || list[0].(map[string]any)["id"] != project || list[0].(map[string]any)["role"] != "editor" {
		t.Fatalf("agent projects = %v", list)
	}

	resp, out = bearer("GET", "/api/v1/tasks", nil)
	if resp.StatusCode != 200 || len(out["tasks"].([]any)) != 1 {
		t.Fatalf("agent in the project: %d %v", resp.StatusCode, out)
	}
	// Changes wait for the two switches of AI apps, the server owner's and the agent's owner's.
	if resp, out := bearer("PATCH", "/api/v1/tasks/"+task, map[string]any{"title": "x"}); resp.StatusCode != 403 || errCode(out) != "writes_disabled_by_owner" {
		t.Fatalf("agent edit with writes off: %d %v", resp.StatusCode, out)
	}
	e.allowWrites(true)
	e.allowMyAssistants(true)
	resp, out = bearer("PATCH", "/api/v1/tasks/"+task, map[string]any{"title": "Water the plants twice"})
	if resp.StatusCode != 200 {
		t.Fatalf("agent edit in its project: %d %v", resp.StatusCode, out)
	}

	// Removed, it sees nothing again.
	e.expect("DELETE", "/api/v1/projects/"+project+"/members/"+agentID, nil, http.StatusNoContent, "")
	if _, out := bearer("GET", "/api/v1/tasks", nil); len(out["tasks"].([]any)) != 0 {
		t.Fatalf("a removed agent still sees tasks: %v", out)
	}
}

// In a created workspace, an agent account in the directory is still its owner's
// to add: a project admin who names someone else's agent gets user_not_found,
// as in a personal workspace (agent-accounts; release 1.18.0 security review).
func TestOthersAgentNotAddedInACreatedWorkspace(t *testing.T) {
	se := newShareEnv(t)
	agentID := se.alice.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")["id"].(string)
	ws := createWorkspace(se.alice, "Family")
	addByEmail(se.alice, se.bob, "/api/v1/workspaces/"+ws+"/members", "bob@example.com", "member")
	// Alice puts her agent to work in the workspace: in one of its projects, and so in its directory.
	se.alice.expect("POST", "/api/v1/projects/"+se.project+"/members", map[string]any{"userId": agentID, "role": "editor"}, http.StatusCreated, "")
	se.alice.expect("POST", "/api/v1/workspaces/"+ws+"/members", map[string]any{"email": "agent+" + agentID + "@agent.local"}, http.StatusCreated, "")
	se.alice.expect("PATCH", "/api/v1/projects/"+se.project, map[string]any{"workspace_id": ws}, http.StatusOK, "")

	resp, out := se.bob.do("POST", "/api/v1/projects", map[string]any{"name": "Bob's plans"})
	se.bob.mustStatus(resp, 201, out)
	theirs := out["id"].(string)
	se.bob.expect("PATCH", "/api/v1/projects/"+theirs, map[string]any{"workspace_id": ws}, http.StatusOK, "")
	se.bob.expect("POST", "/api/v1/projects/"+theirs+"/members", map[string]any{"userId": agentID, "role": "editor"}, http.StatusNotFound, "user_not_found")
	// A person in the directory is still added by id.
	se.bob.expect("POST", "/api/v1/projects/"+theirs+"/members", map[string]any{"userId": se.ids["alice"], "role": "editor"}, http.StatusCreated, "")
}

// Another person's agent is not added by its address either: not to a project
// of a created workspace, not to a project of someone who already shares one
// with it, and not to a workspace.
func TestOthersAgentNotAddedByEmail(t *testing.T) {
	se := newShareEnv(t)
	agentID := se.alice.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")["id"].(string)
	agentEmail := "agent+" + agentID + "@agent.local"
	se.share(se.alice, "bob@example.com", "editor")
	se.alice.expect("POST", "/api/v1/projects/"+se.project+"/members", map[string]any{"userId": agentID, "role": "editor"}, http.StatusCreated, "")

	// Bob shares Home with the agent, so an add by address would be at once.
	resp, out := se.bob.do("POST", "/api/v1/projects", map[string]any{"name": "Bob's plans"})
	se.bob.mustStatus(resp, 201, out)
	theirs := out["id"].(string)
	se.bob.expect("POST", "/api/v1/projects/"+theirs+"/members", map[string]any{"email": agentEmail, "role": "editor"}, http.StatusNotFound, "user_not_found")

	// Bob's own workspace.
	ws := createWorkspace(se.bob, "Bob's team")
	se.bob.expect("POST", "/api/v1/workspaces/"+ws+"/members", map[string]any{"email": agentEmail}, http.StatusNotFound, "user_not_found")

	// A project of that created workspace, with the agent made a member of it the only other way there is.
	se.bob.expect("PATCH", "/api/v1/projects/"+theirs, map[string]any{"workspace_id": ws}, http.StatusOK, "")
	se.bob.expect("POST", "/api/v1/projects/"+theirs+"/members", map[string]any{"email": agentEmail, "role": "editor"}, http.StatusNotFound, "user_not_found")

	// Its owner still adds it by address.
	resp, out = se.alice.do("POST", "/api/v1/projects", map[string]any{"name": "Errands"})
	se.alice.mustStatus(resp, 201, out)
	se.alice.expect("POST", "/api/v1/projects/"+out["id"].(string)+"/members", map[string]any{"email": agentEmail, "role": "editor"}, http.StatusCreated, "")
}

// A new agent shares nothing with its owner, yet its owner adds it to a
// workspace they created at once, by address or by id, never as an invitation
// nobody can accept; switching it on in one of the workspace's projects adds
// it to the workspace too (issue #2993).
func TestOwnAgentJoinsACreatedWorkspace(t *testing.T) {
	se := newShareEnv(t)
	newAgent := func(name string) string {
		return se.alice.expect("POST", "/api/v1/agents", map[string]any{"name": name}, http.StatusCreated, "")["id"].(string)
	}
	ws := createWorkspace(se.alice, "Family")
	se.alice.expect("PATCH", "/api/v1/projects/"+se.project, map[string]any{"workspace_id": ws}, http.StatusOK, "")
	pending := func() []any {
		p, _ := se.alice.expect("GET", "/api/v1/workspaces/"+ws, nil, http.StatusOK, "")["pending"].([]any)
		return p
	}

	// The project switch: into the workspace and the project at once.
	first := newAgent("Chore manager")
	se.alice.expect("POST", "/api/v1/projects/"+se.project+"/members", map[string]any{"userId": first, "role": "editor"}, http.StatusCreated, "")
	if list := se.alice.expect("GET", "/api/v1/agents/"+first+"/projects", nil, http.StatusOK, "")["projects"].([]any); len(list) != 1 {
		t.Fatalf("agent projects = %v", list)
	}

	// By address.
	second := newAgent("Planner")
	se.alice.expect("POST", "/api/v1/workspaces/"+ws+"/members", map[string]any{"email": "agent+" + second + "@agent.local"}, http.StatusCreated, "")
	// By id.
	third := newAgent("Researcher")
	se.alice.expect("POST", "/api/v1/workspaces/"+ws+"/members", map[string]any{"userId": third}, http.StatusCreated, "")
	if p := pending(); len(p) != 0 {
		t.Fatalf("pending = %v", p)
	}
	members := map[string]bool{}
	for _, m := range se.alice.expect("GET", "/api/v1/workspaces/"+ws, nil, http.StatusOK, "")["members"].([]any) {
		members[m.(map[string]any)["userId"].(string)] = true
	}
	for _, id := range []string{first, second, third} {
		if !members[id] {
			t.Fatalf("agent %s not a member: %v", id, members)
		}
	}

	// Only one's own agent is added by id: not a person, not another's agent.
	se.alice.expect("POST", "/api/v1/workspaces/"+ws+"/members", map[string]any{"userId": se.ids["bob"]}, http.StatusNotFound, "user_not_found")
	bobs := se.bob.expect("POST", "/api/v1/agents", map[string]any{"name": "Bob's"}, http.StatusCreated, "")["id"].(string)
	se.alice.expect("POST", "/api/v1/workspaces/"+ws+"/members", map[string]any{"userId": bobs}, http.StatusNotFound, "user_not_found")
	// Nor does the project switch add someone else's agent to the workspace.
	se.alice.expect("POST", "/api/v1/projects/"+se.project+"/members", map[string]any{"userId": bobs, "role": "editor"}, http.StatusNotFound, "user_not_found")
}
