package httpapi

import (
	"net/http"
	"slices"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// agentProjects lists the projects an agent account works in, as its owner sees them.
func agentProjects(t *testing.T, owner *env, agentID string) []string {
	t.Helper()
	var out []string
	for _, p := range owner.expect("GET", "/api/v1/agents/"+agentID+"/projects", nil, http.StatusOK, "")["projects"].([]any) {
		out = append(out, p.(map[string]any)["id"].(string))
	}
	slices.Sort(out)
	return out
}

// defaultWorkspace is the id of c's default workspace.
func defaultWorkspace(t *testing.T, c *env) string {
	t.Helper()
	for _, w := range c.expect("GET", "/api/v1/workspaces", nil, http.StatusOK, "")["workspaces"].([]any) {
		if m := w.(map[string]any); m["default"] == true {
			return m["id"].(string)
		}
	}
	t.Fatal("no default workspace")
	return ""
}

// memberVia is the via list of userID in a project's member list.
func memberVia(t *testing.T, c *env, projectID, userID string) ([]string, bool) {
	t.Helper()
	for _, m := range c.expect("GET", "/api/v1/projects/"+projectID+"/members", nil, http.StatusOK, "")["members"].([]any) {
		mm := m.(map[string]any)
		if mm["userId"] != userID {
			continue
		}
		var via []string
		for _, v := range mm["via"].([]any) {
			via = append(via, v.(map[string]any)["id"].(string))
		}
		return via, true
	}
	return nil, false
}

func newProject(t *testing.T, c *env, name string) string {
	t.Helper()
	resp, out := c.do("POST", "/api/v1/projects", map[string]any{"name": name})
	c.mustStatus(resp, 201, out)
	return out["id"].(string)
}

// The owner's switch reaches every project they own or administer in the
// workspace, now and later, and nothing else; switching it off takes only
// those away (agent-project-access).
func TestAgentWorkspaceAccessReachesAllProjects(t *testing.T) {
	se := newShareEnv(t)
	agentID := se.alice.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")["id"].(string)
	ws := defaultWorkspace(t, se.alice)
	path := "/api/v1/agents/" + agentID + "/workspaces/" + ws + "/access"

	// Off by default.
	if got := se.alice.expect("GET", path, nil, http.StatusOK, ""); got["allProjects"] != false || len(got["leftOut"].([]any)) != 0 {
		t.Fatalf("default access = %v", got)
	}
	// Someone else, and an unknown workspace, get 404; a bad body 400.
	se.bob.expect("GET", path, nil, http.StatusNotFound, "not_found")
	se.bob.expect("PUT", path, map[string]any{"allProjects": true}, http.StatusNotFound, "not_found")
	se.alice.expect("GET", "/api/v1/agents/"+agentID+"/workspaces/nope/access", nil, http.StatusNotFound, "not_found")
	se.alice.expect("PUT", path, map[string]any{"allProjects": "yes"}, http.StatusBadRequest, "invalid_input")
	se.alice.expect("PUT", path, map[string]any{}, http.StatusBadRequest, "invalid_input")
	se.alice.expect("PUT", path, map[string]any{"allProjects": true, "leftOut": []string{"not-mine"}}, http.StatusBadRequest, "invalid_input")

	// Alice owns Home (unshared) and Errands (shared with an editor), and edits
	// Bob's Design, which the switch must not reach.
	errands := newProject(t, se.alice, "Errands")
	addByEmail(se.alice, se.carol, "/api/v1/projects/"+errands+"/members", "carol@example.com", "editor")
	design := newProject(t, se.bob, "Design")
	addByEmail(se.bob, se.alice, "/api/v1/projects/"+design+"/members", "alice@example.com", "editor")
	// Bob makes Alice an admin of Ops, in Bob's own workspace: another
	// workspace, so this switch does not reach it.
	ops := newProject(t, se.bob, "Ops")
	addByEmail(se.bob, se.alice, "/api/v1/projects/"+ops+"/members", "alice@example.com", "admin")

	got := se.alice.expect("PUT", path, map[string]any{"allProjects": true}, http.StatusOK, "")
	if got["allProjects"] != true {
		t.Fatalf("after switch = %v", got)
	}
	want := []string{errands, se.project}
	slices.Sort(want)
	if got := agentProjects(t, se.alice, agentID); !slices.Equal(got, want) {
		t.Fatalf("agent projects = %v, want %v", got, want)
	}
	// Members of Errands see where the agent comes from.
	if via, ok := memberVia(t, se.carol, errands, agentID); !ok || !slices.Contains(via, "workspace-access") {
		t.Fatalf("via on Errands = %v %v", via, ok)
	}

	// A project created later, through REST, is reached at once.
	later := newProject(t, se.alice, "Later")
	if got := agentProjects(t, se.alice, agentID); !slices.Contains(got, later) {
		t.Fatalf("new project not reached: %v", got)
	}

	// A hand share stays when the switch goes off; the rest goes.
	se.alice.expect("POST", "/api/v1/projects/"+errands+"/members", map[string]any{"userId": agentID, "role": "editor"}, http.StatusCreated, "")
	se.alice.expect("PUT", path, map[string]any{"allProjects": false}, http.StatusOK, "")
	if got := agentProjects(t, se.alice, agentID); !slices.Equal(got, []string{errands}) {
		t.Fatalf("after switching off = %v, want only Errands", got)
	}
	if via, _ := memberVia(t, se.alice, errands, agentID); len(via) != 0 {
		t.Fatalf("hand share via = %v", via)
	}
}

// A project kept away from AI assistants is never reached; a project admin
// leaves one agent out and lets it back in; losing the admin role takes the
// agent out at once (agent-project-access).
func TestAgentWorkspaceAccessLimits(t *testing.T) {
	se := newShareEnv(t)
	agentID := se.alice.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")["id"].(string)
	// Alice's workspace Work, where Bob owns Ops and makes Alice an admin.
	ws := createWorkspace(se.alice, "Work")
	addByEmail(se.alice, se.bob, "/api/v1/workspaces/"+ws+"/members", "bob@example.com", "member")
	addByEmail(se.alice, se.carol, "/api/v1/workspaces/"+ws+"/members", "carol@example.com", "member")
	path := "/api/v1/agents/" + agentID + "/workspaces/" + ws + "/access"
	ops := newProject(t, se.bob, "Ops")
	se.bob.expect("PATCH", "/api/v1/projects/"+ops, map[string]any{"workspace_id": ws}, http.StatusOK, "")
	addByEmail(se.bob, se.alice, "/api/v1/projects/"+ops+"/members", "alice@example.com", "admin")
	kept := newProject(t, se.alice, "Private")
	se.alice.expect("PATCH", "/api/v1/projects/"+kept, map[string]any{"workspace_id": ws}, http.StatusOK, "")
	se.alice.expect("PUT", "/api/v1/projects/"+kept+"/agent-access", map[string]any{"kept_away": true}, http.StatusOK, "")

	se.alice.expect("PUT", path, map[string]any{"allProjects": true}, http.StatusOK, "")
	if got := agentProjects(t, se.alice, agentID); slices.Contains(got, kept) || !slices.Contains(got, ops) || slices.Contains(got, se.project) {
		t.Fatalf("agent projects = %v", got)
	}
	// It joined the workspace's directory to be there.
	if _, ok := memberVia(t, se.bob, ops, agentID); !ok {
		t.Fatal("agent not listed on Ops")
	}
	// Kept away later: the agent leaves; allowed again: it comes back.
	se.bob.expect("PUT", "/api/v1/projects/"+ops+"/agent-access", map[string]any{"kept_away": true}, http.StatusOK, "")
	if got := agentProjects(t, se.alice, agentID); slices.Contains(got, ops) {
		t.Fatalf("kept-away project still reached: %v", got)
	}
	se.bob.expect("PUT", "/api/v1/projects/"+ops+"/agent-access", map[string]any{"kept_away": false}, http.StatusOK, "")
	if got := agentProjects(t, se.alice, agentID); !slices.Contains(got, ops) {
		t.Fatalf("allowed project not reached again: %v", got)
	}

	// Bob, Ops' owner, leaves the agent out; Carol, a viewer, may not; an agent
	// that is not there is unknown.
	left := "/api/v1/projects/" + ops + "/agents/" + agentID + "/left-out"
	addByEmail(se.bob, se.carol, "/api/v1/projects/"+ops+"/members", "carol@example.com", "viewer")
	se.carol.expect("PUT", left, map[string]any{"leftOut": true}, http.StatusForbidden, "forbidden")
	se.bob.expect("PUT", "/api/v1/projects/"+ops+"/agents/someone/left-out", map[string]any{"leftOut": true}, http.StatusNotFound, "not_found")
	se.bob.expect("PUT", left, map[string]any{"leftOut": "yes"}, http.StatusBadRequest, "invalid_input")
	se.bob.expect("PUT", left, map[string]any{"leftOut": true}, http.StatusOK, "")
	if got := agentProjects(t, se.alice, agentID); slices.Contains(got, ops) {
		t.Fatalf("left-out project still reached: %v", got)
	}
	// Its owner sees it among the left-out projects, and Bob lets it back in.
	if got := se.alice.expect("GET", path, nil, http.StatusOK, "")["leftOut"].([]any); len(got) != 1 || got[0] != ops {
		t.Fatalf("leftOut = %v", got)
	}
	se.bob.expect("PUT", left, map[string]any{"leftOut": false}, http.StatusOK, "")
	if got := agentProjects(t, se.alice, agentID); !slices.Contains(got, ops) {
		t.Fatalf("let back in, not reached: %v", got)
	}

	// Alice is an editor now: the agent leaves Ops with the recomputation.
	se.bob.expect("PATCH", "/api/v1/projects/"+ops+"/members/"+se.ids["alice"], map[string]any{"role": "editor"}, http.StatusOK, "")
	if got := agentProjects(t, se.alice, agentID); slices.Contains(got, ops) {
		t.Fatalf("agent still in Ops after its owner lost the admin role: %v", got)
	}
}

// A project a device creates while offline reaches the agent when it syncs,
// and deleting the agent removes its access (agent-project-access).
func TestAgentWorkspaceAccessFromSyncAndDeletion(t *testing.T) {
	se := newShareEnv(t)
	agentID := se.alice.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")["id"].(string)
	path := "/api/v1/agents/" + agentID + "/workspaces/" + defaultWorkspace(t, se.alice) + "/access"
	se.alice.expect("PUT", path, map[string]any{"allProjects": true}, http.StatusOK, "")

	project := ids.New()
	now := time.Now().UnixMilli()
	syncOnce(se.alice, "laptop", 0, []map[string]any{
		{"id": ids.New(), "entity": "project", "entityId": project, "field": "name", "value": "Offline plans", "ts": now, "device": "laptop"},
	})
	if got := agentProjects(t, se.alice, agentID); !slices.Contains(got, project) {
		t.Fatalf("project from sync not reached: %v", got)
	}
	// An agent token reads it.
	secret := se.alice.expect("POST", "/api/v1/agents/"+agentID+"/tokens", map[string]any{"name": "Runner"}, http.StatusCreated, "")["secret"].(string)
	if resp, out := se.alice.bearerClient().do("GET", "/api/v1/projects/"+project, nil, "Authorization", "Bearer "+secret); resp.StatusCode != 200 {
		t.Fatalf("agent reads the project: %d %v", resp.StatusCode, out)
	}

	se.alice.expect("DELETE", "/api/v1/agents/"+agentID, nil, http.StatusNoContent, "")
	if _, ok := memberVia(t, se.alice, project, agentID); ok {
		t.Fatal("a deleted agent is still a member")
	}
	var n int
	if err := se.alice.sync.DB().QueryRow(`SELECT (SELECT COUNT(*) FROM agent_project_grants) + (SELECT COUNT(*) FROM agent_workspace_access)`).Scan(&n); err != nil || n != 0 {
		t.Fatalf("rows left after deleting the agent: %d %v", n, err)
	}
}

// Someone else moving a project under one kept away from AI assistants, which
// the agent's owner cannot see, takes the agent out at once; moving it back
// brings it back (agent-project-access).
func TestAgentWorkspaceAccessInheritedKeptAway(t *testing.T) {
	se := newShareEnv(t)
	agentID := se.alice.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")["id"].(string)
	ws := createWorkspace(se.alice, "Work")
	addByEmail(se.alice, se.bob, "/api/v1/workspaces/"+ws+"/members", "bob@example.com", "member")
	child := newProject(t, se.bob, "Child")
	se.bob.expect("PATCH", "/api/v1/projects/"+child, map[string]any{"workspace_id": ws}, http.StatusOK, "")
	addByEmail(se.bob, se.alice, "/api/v1/projects/"+child+"/members", "alice@example.com", "admin")
	parent := newProject(t, se.bob, "Hidden")
	se.bob.expect("PATCH", "/api/v1/projects/"+parent, map[string]any{"workspace_id": ws}, http.StatusOK, "")
	se.bob.expect("PUT", "/api/v1/projects/"+parent+"/agent-access", map[string]any{"kept_away": true}, http.StatusOK, "")

	se.alice.expect("PUT", "/api/v1/agents/"+agentID+"/workspaces/"+ws+"/access", map[string]any{"allProjects": true}, http.StatusOK, "")
	if got := agentProjects(t, se.alice, agentID); !slices.Contains(got, child) {
		t.Fatalf("Child not reached: %v", got)
	}
	se.bob.expect("PATCH", "/api/v1/projects/"+child, map[string]any{"parent_id": parent}, http.StatusOK, "")
	if got := agentProjects(t, se.alice, agentID); slices.Contains(got, child) {
		t.Fatalf("Child under a kept-away project still reached: %v", got)
	}
	// Alice herself changing something else does not bring it back.
	se.alice.expect("PATCH", "/api/v1/projects/"+child, map[string]any{"name": "Child 2"}, http.StatusOK, "")
	if got := agentProjects(t, se.alice, agentID); slices.Contains(got, child) {
		t.Fatalf("Child reached again after a rename: %v", got)
	}
	// Allowing the parent again brings it back.
	se.bob.expect("PUT", "/api/v1/projects/"+parent+"/agent-access", map[string]any{"kept_away": false}, http.StatusOK, "")
	if got := agentProjects(t, se.alice, agentID); !slices.Contains(got, child) {
		t.Fatalf("Child not reached after the parent is allowed: %v", got)
	}
}
