package httpapi

import (
	"slices"
	"strings"
	"testing"
)

// Sharing a project with its sub-projects (OpenSpec change share-sub-projects).

// subTree adds x and y under Home and z under y, as alice, and returns their ids.
func (se *shareEnv) subTree() (x, y, z string) {
	se.alice.t.Helper()
	mk := func(name, parent string) string {
		resp, out := se.alice.do("POST", "/api/v1/projects", map[string]any{"name": name, "parent_id": parent})
		se.alice.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	x = mk("x", se.project)
	y = mk("y", se.project)
	z = mk("z", y)
	return x, y, z
}

// projectRoleOf is who's role on a project as their member list says, "" for 404.
func projectRoleOf(who *env, project string) string {
	who.t.Helper()
	resp, out := who.do("GET", "/api/v1/projects/"+project+"/members", nil)
	if resp.StatusCode == 404 {
		return ""
	}
	who.mustStatus(resp, 200, out)
	return out["role"].(string)
}

// treeAnswer reads "changed" and "skipped" of an answer's subprojects as
// "id,id" and "id:reason,…".
// sortedJoin is ids sorted and joined, as treeAnswer gives them.
func sortedJoin(ids ...string) string {
	ids = slices.Clone(ids)
	slices.Sort(ids)
	return strings.Join(ids, ",")
}

func treeAnswer(t *testing.T, out map[string]any) (changed, skipped string) {
	t.Helper()
	tree, ok := out["subprojects"].(map[string]any)
	if !ok {
		t.Fatalf("no subprojects in %v", out)
	}
	var c, s []string
	for _, x := range tree["changed"].([]any) {
		c = append(c, x.(map[string]any)["projectId"].(string))
	}
	for _, x := range tree["skipped"].([]any) {
		m := x.(map[string]any)
		s = append(s, m["projectId"].(string)+":"+m["reason"].(string))
	}
	slices.Sort(c)
	slices.Sort(s)
	return strings.Join(c, ","), strings.Join(s, ",")
}

func TestSubprojectRoutesAuth(t *testing.T) {
	se := newShareEnv(t)
	x, y, z := se.subTree()
	p := "/api/v1/projects/" + se.project
	anon := newClientFor(se.alice)
	resp, out := anon.do("POST", p+"/members", map[string]any{"email": "bob@example.com", "role": "viewer", "subprojects": true})
	anon.mustStatus(resp, 401, out)
	resp, out = anon.do("DELETE", p+"/members/x?subprojects=true", nil)
	anon.mustStatus(resp, 401, out)
	// A non-member is told the project does not exist.
	resp, out = se.bob.do("POST", p+"/members", map[string]any{"email": "carol@example.com", "role": "viewer", "subprojects": true})
	se.bob.mustStatus(resp, 404, out)
	if errCode(out) != "not_found" {
		t.Fatalf("non-member = %v", out)
	}
	// An editor of Home is refused, and nothing is written anywhere.
	se.share(se.alice, "bob@example.com", "editor")
	se.share(se.alice, "carol@example.com", "viewer")
	resp, out = se.bob.do("POST", p+"/members", map[string]any{"email": "carol@example.com", "role": "viewer", "subprojects": true})
	se.bob.mustStatus(resp, 403, out)
	if errCode(out) != "forbidden" {
		t.Fatalf("editor = %v", out)
	}
	for _, id := range []string{x, y, z} {
		if r := projectRoleOf(se.carol, id); r != "" {
			t.Fatalf("carol on %s: %s", id, r)
		}
	}
	// The removal's parameter is a boolean.
	resp, out = se.alice.do("DELETE", p+"/members/"+se.ids["bob"]+"?subprojects=maybe", nil)
	se.alice.mustStatus(resp, 400, out)
	resp, out = se.alice.do("DELETE", p+"/grants/g?subprojects=maybe", nil)
	se.alice.mustStatus(resp, 400, out)
	if r := projectRoleOf(se.bob, se.project); r != "editor" {
		t.Fatalf("a refused removal changed bob: %s", r)
	}
}

func TestSubprojectAddAndRemoveRoutes(t *testing.T) {
	se := newShareEnv(t)
	x, y, z := se.subTree()
	p := "/api/v1/projects/" + se.project
	// Alice and bob share another project, so adding him is immediate.
	resp, out := se.alice.do("POST", "/api/v1/projects", map[string]any{"name": "Other"})
	se.alice.mustStatus(resp, 201, out)
	addByEmail(se.alice, se.bob, "/api/v1/projects/"+out["id"].(string)+"/members", "bob@example.com", "viewer")

	resp, out = se.alice.do("POST", p+"/members", map[string]any{"email": "bob@example.com", "role": "editor", "subprojects": true})
	se.alice.mustStatus(resp, 201, out)
	if changed, skipped := treeAnswer(t, out); changed != sortedJoin(x, y, z) || skipped != "" {
		t.Fatalf("changed %s skipped %s", changed, skipped)
	}
	if len(memberIDs(out)) != 2 {
		t.Fatalf("Home's members = %v", out["members"])
	}
	for _, id := range []string{se.project, x, y, z} {
		if r := projectRoleOf(se.bob, id); r != "editor" {
			t.Fatalf("bob on %s: %q", id, r)
		}
	}
	// Bob's devices receive the tree.
	_, _, last := syncAll(se.bob, "bob-1", 0)
	var shared []string
	for _, m := range last["memberships"].([]any) {
		shared = append(shared, m.(map[string]any)["projectId"].(string))
	}
	for _, id := range []string{se.project, x, y, z} {
		if !slices.Contains(shared, id) {
			t.Fatalf("bob's sync lacks %s: %v", id, shared)
		}
	}
	if n := auditCount(se.alice, "project.member_added", se.ids["alice"], se.ids["bob"]); n < 4 {
		t.Fatalf("member_added events = %d", n)
	}
	// Without the option an add answers no tree.
	_, out = se.alice.do("POST", p+"/members", map[string]any{"email": "carol@example.com", "role": "viewer"})
	if _, has := out["subprojects"]; has {
		t.Fatalf("an add without the option answered a tree: %v", out)
	}

	// Remove from the tree: 200 with what it reached.
	resp, out = se.alice.do("DELETE", p+"/members/"+se.ids["bob"]+"?subprojects=true", nil)
	se.alice.mustStatus(resp, 200, out)
	if changed, _ := treeAnswer(t, out); changed != sortedJoin(x, y, z) {
		t.Fatalf("removed from %s", changed)
	}
	for _, id := range []string{se.project, x, y, z} {
		if r := projectRoleOf(se.bob, id); r != "" {
			t.Fatalf("bob still on %s: %q", id, r)
		}
	}
}

// An invitation carries the choice until it is accepted, and is applied with
// the inviter's rights at that moment.
func TestSubprojectInvitationUsesRightsAtAcceptance(t *testing.T) {
	se := newShareEnv(t)
	x, y, z := se.subTree()
	p := "/api/v1/projects/" + se.project
	// Bob is a stranger: the add becomes an invitation that includes the tree.
	resp, out := se.alice.do("POST", p+"/members", map[string]any{"email": "bob@example.com", "role": "admin", "subprojects": true})
	se.alice.mustStatus(resp, 202, out)
	if _, has := out["subprojects"]; has || out["pending"] != true {
		t.Fatalf("invitation answer = %v", out)
	}
	if r := projectRoleOf(se.bob, x); r != "" {
		t.Fatalf("bob on x before accepting: %q", r)
	}
	acceptInvitations(se.bob)
	for _, id := range []string{se.project, x, y, z} {
		if r := projectRoleOf(se.bob, id); r != "admin" {
			t.Fatalf("bob on %s: %q", id, r)
		}
	}
	// Bob, admin of the tree, invites carol (a stranger to him) with the tree.
	resp, out = se.bob.do("POST", p+"/members", map[string]any{"email": "carol@example.com", "role": "editor", "subprojects": true})
	se.bob.mustStatus(resp, 202, out)
	// Before carol answers, alice makes bob a viewer of x.
	resp, out = se.alice.do("PATCH", "/api/v1/projects/"+x+"/members/"+se.ids["bob"], map[string]any{"role": "viewer"})
	se.alice.mustStatus(resp, 200, out)
	acceptInvitations(se.carol)
	got := map[string]string{}
	for _, id := range []string{se.project, x, y, z} {
		got[id] = projectRoleOf(se.carol, id)
	}
	if got[se.project] != "editor" || got[x] != "" || got[y] != "editor" || got[z] != "editor" {
		t.Fatalf("carol = %v (x must be skipped: bob lost the right to share it)", got)
	}
}

func TestSubprojectGroupGrantRoutes(t *testing.T) {
	se := newShareEnv(t)
	x, y, z := se.subTree()
	ws := createWorkspace(se.alice, "Family")
	addByEmail(se.alice, se.bob, "/api/v1/workspaces/"+ws+"/members", "bob@example.com", "")
	resp, out := se.alice.do("POST", "/api/v1/workspaces/"+ws+"/groups", map[string]any{"name": "Adults"})
	se.alice.mustStatus(resp, 201, out)
	group := out["id"].(string)
	resp, out = se.alice.do("PUT", "/api/v1/workspaces/"+ws+"/groups/"+group+"/members/"+se.ids["bob"], nil)
	se.alice.mustStatus(resp, 200, out)
	for _, id := range []string{se.project, x, y, z} {
		resp, out = se.alice.do("PATCH", "/api/v1/projects/"+id, map[string]any{"workspace_id": ws})
		se.alice.mustStatus(resp, 200, out)
	}
	p := "/api/v1/projects/" + se.project
	resp, out = se.alice.do("POST", p+"/grants", map[string]any{"groupId": group, "role": "editor", "subprojects": true})
	se.alice.mustStatus(resp, 201, out)
	if changed, skipped := treeAnswer(t, out); changed != sortedJoin(x, y, z) || skipped != "" {
		t.Fatalf("changed %s skipped %s", changed, skipped)
	}
	if len(out["grants"].([]any)) != 1 {
		t.Fatalf("Home's grants = %v", out["grants"])
	}
	for _, id := range []string{se.project, x, y, z} {
		if r := projectRoleOf(se.bob, id); r != "editor" {
			t.Fatalf("bob on %s: %q", id, r)
		}
	}
	var granted int
	_ = se.alice.db.QueryRow(`SELECT COUNT(*) FROM audit_events WHERE name = 'project.grant_added'`).Scan(&granted)
	if granted != 4 {
		t.Fatalf("grant_added events = %d, want Home and its 3 sub-projects", granted)
	}
	resp, out = se.alice.do("DELETE", p+"/grants/"+group+"?subprojects=true", nil)
	se.alice.mustStatus(resp, 200, out)
	if changed, _ := treeAnswer(t, out); changed != sortedJoin(x, y, z) {
		t.Fatalf("removed from %s", changed)
	}
	for _, id := range []string{se.project, x, y, z} {
		if r := projectRoleOf(se.bob, id); r != "" {
			t.Fatalf("bob still on %s: %q", id, r)
		}
	}
}

// An invitation lists the sub-projects when it is made: one added under the
// project before the answer stays private (share-sub-projects D4).
func TestSubprojectInvitationListsTheTreeWhenMade(t *testing.T) {
	se := newShareEnv(t)
	x, y, z := se.subTree()
	p := "/api/v1/projects/" + se.project
	resp, out := se.alice.do("POST", p+"/members", map[string]any{"email": "bob@example.com", "role": "editor", "subprojects": true})
	se.alice.mustStatus(resp, 202, out)
	resp, out = se.alice.do("POST", "/api/v1/projects", map[string]any{"name": "later", "parent_id": se.project})
	se.alice.mustStatus(resp, 201, out)
	later := out["id"].(string)
	acceptInvitations(se.bob)
	for _, id := range []string{se.project, x, y, z} {
		if r := projectRoleOf(se.bob, id); r != "editor" {
			t.Fatalf("bob on %s: %q", id, r)
		}
	}
	if r := projectRoleOf(se.bob, later); r != "" {
		t.Fatalf("bob on the sub-project added after the invitation: %q", r)
	}
}

// Each role change of a tree change names its project in the audit log.
func TestSubprojectRoleChangesNameTheProject(t *testing.T) {
	se := newShareEnv(t)
	x, y, z := se.subTree()
	resp, out := se.alice.do("POST", "/api/v1/projects/"+se.project+"/members", map[string]any{"email": "bob@example.com", "role": "viewer", "subprojects": true})
	se.alice.mustStatus(resp, 202, out)
	acceptInvitations(se.bob)
	rows, err := se.alice.db.Query(`SELECT COALESCE(json_extract(details, '$.shared_project_id'), '') FROM audit_events
		WHERE name = 'role.changed' AND json_extract(details, '$.to') = 'project.viewer'`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var named []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			t.Fatal(err)
		}
		named = append(named, id)
	}
	if got := sortedJoin(named...); got != sortedJoin(se.project, x, y, z) {
		t.Fatalf("role.changed names %q, want Home and its sub-projects", got)
	}
}
