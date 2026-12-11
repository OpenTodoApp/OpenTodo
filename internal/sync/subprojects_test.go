package sync

import (
	"errors"
	"fmt"
	"slices"
	"strings"
	"testing"
)

// Sharing a project with its sub-projects (OpenSpec change share-sub-projects).

var withSubs = TreeOptions{Subprojects: true}

// newTree: alice owns Home ("p") with the sub-projects x and y, and y / z
// under y; each sub-project holds one task.
func newTree(t *testing.T) *sharingFixture {
	t.Helper()
	f := newSharing(t)
	f.apply("alice", "A",
		f.op("project", "x", "name", `"x"`), f.op("project", "x", "parent_id", `"p"`),
		f.op("project", "y", "name", `"y"`), f.op("project", "y", "parent_id", `"p"`),
		f.op("project", "z", "name", `"z"`), f.op("project", "z", "parent_id", `"y"`),
		f.op("task", "tx", "title", `"In x"`), f.op("task", "tx", "project_id", `"x"`),
		f.op("task", "tz", "title", `"In z"`), f.op("task", "tz", "project_id", `"z"`),
	)
	return f
}

// role is user's role on project ("" for none), as every check reads it.
func (f *sharingFixture) role(user, project string) string {
	f.t.Helper()
	r, _, err := projectRole(f.ctx, f.s.db, user, project)
	if err != nil {
		f.t.Fatal(err)
	}
	return r
}

// roleMap is "project:role" of user on each project, "-" for none.
func (f *sharingFixture) roleMap(user string, projects ...string) string {
	f.t.Helper()
	var out []string
	for _, p := range projects {
		r := f.role(user, p)
		if r == "" {
			r = "-"
		}
		out = append(out, p+":"+r)
	}
	return strings.Join(out, " ")
}

func changedIDs(tree *Subprojects) string {
	if tree == nil {
		return "<nil>"
	}
	var out []string
	for _, c := range tree.Changed {
		out = append(out, c.ProjectID)
	}
	return strings.Join(out, ",")
}

func skippedIDs(tree *Subprojects) string {
	if tree == nil {
		return "<nil>"
	}
	var out []string
	for _, s := range tree.Skipped {
		out = append(out, s.ProjectID+":"+s.Reason)
	}
	return strings.Join(out, ",")
}

func (f *sharingFixture) isShared(project string) bool {
	f.t.Helper()
	var n int
	if err := f.s.db.QueryRow(`SELECT COUNT(*) FROM project_scopes WHERE project_id = ?`, project).Scan(&n); err != nil {
		f.t.Fatal(err)
	}
	return n > 0
}

func (f *sharingFixture) opCount() int {
	f.t.Helper()
	var n int
	if err := f.s.db.QueryRow(`SELECT COUNT(*) FROM ops`).Scan(&n); err != nil {
		f.t.Fatal(err)
	}
	return n
}

func TestSubprojectsShareTheTree(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	ops := f.opCount()
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleEditor, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := changedIDs(ch.Subprojects); got != "x,y,z" {
		t.Fatalf("changed = %s, want x,y,z", got)
	}
	if got := skippedIDs(ch.Subprojects); got != "" {
		t.Fatalf("skipped = %s", got)
	}
	if got := f.roleMap("bob", "p", "x", "y", "z", "secret"); got != "p:editor x:editor y:editor z:editor secret:-" {
		t.Fatalf("bob: %s", got)
	}
	// Membership is never an op: sharing relabels, it writes nothing.
	if n := f.opCount(); n != ops {
		t.Fatalf("ops %d -> %d", ops, n)
	}
	// Bob's devices receive the tree with its parents.
	pulled, _ := f.pullAll("bob", "B", 0)
	ids := entityIDs(pulled)
	for _, want := range []string{"p", "x", "y", "z", "tx", "tz"} {
		if !slices.Contains(ids, want) {
			t.Fatalf("bob's pull lacks %s: %v", want, ids)
		}
	}
	if slices.Contains(ids, "secret") || slices.Contains(ids, "inbox") {
		t.Fatalf("bob's pull holds alice's private data: %v", ids)
	}
	if got := f.field("bob", "project", "z", "parent_id"); got != `"y"` {
		t.Fatalf("z's parent for bob = %s", got)
	}
	if !slices.Contains(ch.Audience, "bob") {
		t.Fatalf("audience %v lacks bob", ch.Audience)
	}
}

func TestSubprojectsWithoutTheOption(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	ch, err := f.s.AddMember(f.ctx, "alice", "p", "bob", RoleEditor)
	if err != nil || ch.Subprojects != nil {
		t.Fatalf("add: %+v %v", ch, err)
	}
	if got := f.roleMap("bob", "p", "x", "y", "z"); got != "p:editor x:- y:- z:-" {
		t.Fatalf("bob: %s", got)
	}
	if f.isShared("x") || f.isShared("y") {
		t.Fatal("a sub-project was shared without the option")
	}
}

// Carol keeps her own project under Home private: it is never touched,
// counted or named.
func TestSubprojectsAnotherMembersPrivateProject(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	f.add("alice", "carol", RoleEditor)
	f.apply("carol", "C", f.op("project", "cl", "name", `"Carol's list"`), f.op("project", "cl", "parent_id", `"p"`),
		f.op("task", "tc", "title", `"Carol's task"`), f.op("task", "tc", "project_id", `"cl"`))
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleEditor, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := changedIDs(ch.Subprojects) + " " + skippedIDs(ch.Subprojects); strings.Contains(got, "cl") {
		t.Fatalf("carol's project named: %s", got)
	}
	if f.isShared("cl") || f.role("bob", "cl") != "" || f.role("alice", "cl") != "" {
		t.Fatal("carol's private project changed hands")
	}
	if got := f.field("bob", "task", "tc", "title"); got != "<none>" {
		t.Fatalf("bob reads carol's task: %s", got)
	}
	if got := f.field("carol", "task", "tc", "title"); got != `"Carol's task"` {
		t.Fatalf("carol lost her task: %s", got)
	}
	// Removing from the tree does not reach it either.
	ch, err = f.s.RemoveMemberTree(f.ctx, "alice", "p", "bob", withSubs)
	if err != nil || strings.Contains(changedIDs(ch.Subprojects)+skippedIDs(ch.Subprojects), "cl") {
		t.Fatalf("remove: %+v %v", ch.Subprojects, err)
	}
}

// Dan is an admin of Home, a viewer of x and an admin of y; z is alice's
// private project under y that dan cannot see.
func TestSubprojectsMemberWhoCannotSeeOrShareASubproject(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	if _, err := f.s.db.Exec(`INSERT INTO users(id,email,name,password_hash,created_at) VALUES('dan','dan@example.com','dan','h',1)`); err != nil {
		t.Fatal(err)
	}
	f.add("alice", "dan", RoleAdmin)
	if _, err := f.s.AddMember(f.ctx, "alice", "x", "dan", RoleViewer); err != nil {
		t.Fatal(err)
	}
	if _, err := f.s.AddMember(f.ctx, "alice", "y", "dan", RoleAdmin); err != nil {
		t.Fatal(err)
	}
	ch, err := f.s.AddMemberTree(f.ctx, "dan", "p", "bob", RoleEditor, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := changedIDs(ch.Subprojects); got != "y" {
		t.Fatalf("changed = %s, want y", got)
	}
	if got := skippedIDs(ch.Subprojects); got != "x:forbidden" {
		t.Fatalf("skipped = %s, want x:forbidden", got)
	}
	if got := f.roleMap("bob", "p", "x", "y", "z"); got != "p:editor x:- y:editor z:-" {
		t.Fatalf("bob: %s", got)
	}
	if f.isShared("z") {
		t.Fatal("dan shared alice's private z")
	}
	// An admin cannot hand out admin anywhere, so an admin add is refused on Home itself.
	if _, err := f.s.AddMemberTree(f.ctx, "dan", "p", "carol", RoleAdmin, withSubs); !errors.Is(err, ErrForbidden) {
		t.Fatalf("admin grants admin: %v", err)
	}
}

// A refusal on Home itself writes nothing anywhere.
func TestSubprojectsEditorCannotShareTheTree(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	if _, err := f.s.AddMemberTree(f.ctx, "alice", "p", "carol", RoleEditor, withSubs); err != nil {
		t.Fatal(err)
	}
	var grants int
	_ = f.s.db.QueryRow(`SELECT COUNT(*) FROM project_grants`).Scan(&grants)
	if _, err := f.s.AddMemberTree(f.ctx, "carol", "p", "bob", RoleViewer, withSubs); !errors.Is(err, ErrForbidden) {
		t.Fatalf("editor shares: %v", err)
	}
	var after int
	_ = f.s.db.QueryRow(`SELECT COUNT(*) FROM project_grants`).Scan(&after)
	if after != grants || f.roleMap("bob", "p", "x", "y", "z") != "p:- x:- y:- z:-" {
		t.Fatalf("grants %d -> %d, bob %s", grants, after, f.roleMap("bob", "p", "x", "y", "z"))
	}
	// A stranger is told the project does not exist.
	if _, err := f.s.AddMemberTree(f.ctx, "bob", "p", "carol", RoleViewer, withSubs); !errors.Is(err, ErrNotFound) {
		t.Fatalf("stranger: %v", err)
	}
}

func TestSubprojectsNeverLowerARole(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	if _, err := f.s.AddMember(f.ctx, "alice", "x", "bob", RoleAdmin); err != nil {
		t.Fatal(err)
	}
	if _, err := f.s.AddMember(f.ctx, "alice", "z", "bob", RoleViewer); err != nil {
		t.Fatal(err)
	}
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleEditor, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := f.roleMap("bob", "p", "x", "y", "z"); got != "p:editor x:admin y:editor z:editor" {
		t.Fatalf("bob: %s", got)
	}
	if got := skippedIDs(ch.Subprojects); got != "x:already_member" {
		t.Fatalf("skipped = %s", got)
	}
	// z was raised from viewer, y added.
	for _, c := range ch.Subprojects.Changed {
		want := map[string]string{"y": ":editor", "z": "viewer:editor"}[c.ProjectID]
		if c.From+":"+c.To != want {
			t.Fatalf("%s: %s:%s, want %s", c.ProjectID, c.From, c.To, want)
		}
	}
	// Alice never loses ownership of a sub-project either.
	if got := f.roleMap("alice", "p", "x", "y", "z"); got != "p:owner x:owner y:owner z:owner" {
		t.Fatalf("alice: %s", got)
	}
}

// The highest of a direct and a group grant wins on a sub-project.
func TestSubprojectsNestedRolesWithGroups(t *testing.T) {
	t.Parallel()
	f := newDirTree(t)
	g, _, _ := f.s.CreateGroup(f.ctx, "alice", f.ws, "Adults")
	f.must(f.s.SetGroupMember(f.ctx, "alice", f.ws, g.ID, "bob", true))
	if _, err := f.s.SetGroupGrant(f.ctx, "alice", "y", g.ID, RoleAdmin, true); err != nil {
		t.Fatal(err)
	}
	if _, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleViewer, withSubs); err != nil {
		t.Fatal(err)
	}
	if got := f.roleMap("bob", "p", "x", "y", "z"); got != "p:viewer x:viewer y:admin z:viewer" {
		t.Fatalf("bob: %s", got)
	}
}

// newDirTree is newTree in alice's created workspace Family, with bob and
// carol in its directory.
func newDirTree(t *testing.T) *dirFixture {
	t.Helper()
	f := newDir(t)
	f.join("bob", "carol")
	ws := fmt.Sprintf("%q", f.ws)
	f.apply("alice", "A", f.op("project", "p", "workspace_id", ws),
		f.op("project", "x", "name", `"x"`), f.op("project", "x", "parent_id", `"p"`), f.op("project", "x", "workspace_id", ws),
		f.op("project", "y", "name", `"y"`), f.op("project", "y", "parent_id", `"p"`), f.op("project", "y", "workspace_id", ws),
		f.op("project", "z", "name", `"z"`), f.op("project", "z", "parent_id", `"y"`), f.op("project", "z", "workspace_id", ws),
	)
	return f
}

func TestSubprojectsRemoveFromTheTreeKeepsGroupAccess(t *testing.T) {
	t.Parallel()
	f := newDirTree(t)
	g, _, _ := f.s.CreateGroup(f.ctx, "alice", f.ws, "Adults")
	f.must(f.s.SetGroupMember(f.ctx, "alice", f.ws, g.ID, "bob", true))
	if _, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleEditor, withSubs); err != nil {
		t.Fatal(err)
	}
	if _, err := f.s.SetGroupGrant(f.ctx, "alice", "y", g.ID, RoleEditor, true); err != nil {
		t.Fatal(err)
	}
	// Carol is on x only, directly: removing bob never touches her.
	if _, err := f.s.AddMember(f.ctx, "alice", "x", "carol", RoleViewer); err != nil {
		t.Fatal(err)
	}
	ch, err := f.s.RemoveMemberTree(f.ctx, "alice", "p", "bob", withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := changedIDs(ch.Subprojects); got != "x,y,z" {
		t.Fatalf("changed = %s", got)
	}
	if got := f.roleMap("bob", "p", "x", "y", "z"); got != "p:- x:- y:editor z:-" {
		t.Fatalf("bob: %s", got)
	}
	if got := f.roles("y"); got != "alice:owner: bob:editor:"+g.ID {
		t.Fatalf("y: %s", got)
	}
	if got := f.role("carol", "x"); got != RoleViewer {
		t.Fatalf("carol on x: %s", got)
	}
	// A second removal has nothing left to do: y's group access is not a direct grant.
	if _, err := f.s.RemoveMemberTree(f.ctx, "alice", "p", "bob", withSubs); !errors.Is(err, ErrNotFound) {
		t.Fatalf("second removal: %v", err)
	}
}

func TestSubprojectsRemoveNeverRemovesTheOwner(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	f.add("alice", "bob", RoleAdmin)
	// Bob puts his own project under Home and shares it with alice as admin.
	f.apply("bob", "B", f.op("project", "b1", "name", `"Bob's"`), f.op("project", "b1", "parent_id", `"p"`))
	if _, err := f.s.AddMember(f.ctx, "bob", "b1", "alice", RoleAdmin); err != nil {
		t.Fatal(err)
	}
	ch, err := f.s.RemoveMemberTree(f.ctx, "alice", "p", "bob", withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := skippedIDs(ch.Subprojects); got != "b1:forbidden" {
		t.Fatalf("skipped = %s", got)
	}
	if got := f.roleMap("bob", "p", "b1"); got != "p:- b1:owner" {
		t.Fatalf("bob: %s", got)
	}
}

func TestSubprojectsLeaveTheTree(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	if _, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleEditor, withSubs); err != nil {
		t.Fatal(err)
	}
	f.apply("bob", "B", f.op("project", "b1", "name", `"Bob's"`), f.op("project", "b1", "parent_id", `"x"`))
	if _, err := f.s.AddMember(f.ctx, "bob", "b1", "alice", RoleEditor); err != nil {
		t.Fatal(err)
	}
	ch, err := f.s.RemoveMemberTree(f.ctx, "bob", "p", "bob", withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := skippedIDs(ch.Subprojects); got != "b1:owner_must_transfer" {
		t.Fatalf("skipped = %s", got)
	}
	if got := f.roleMap("bob", "p", "x", "y", "z", "b1"); got != "p:- x:- y:- z:- b1:owner" {
		t.Fatalf("bob: %s", got)
	}
}

// Synced data can hold a cycle (parent_id is an ordinary field): the walk
// stops, and Home is never changed twice.
func TestSubprojectsStopOnCycles(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	f.apply("alice", "A", f.op("project", "p", "parent_id", `"z"`),
		f.op("project", "c1", "name", `"c1"`), f.op("project", "c1", "parent_id", `"c2"`),
		f.op("project", "c2", "name", `"c2"`), f.op("project", "c2", "parent_id", `"c1"`),
		f.op("project", "self", "name", `"self"`), f.op("project", "self", "parent_id", `"self"`))
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleEditor, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := changedIDs(ch.Subprojects); got != "x,y,z" {
		t.Fatalf("changed = %s", got)
	}
	// A cycle that does not hold the project is never reached; one that holds
	// only itself ends at once.
	for _, root := range []string{"c1", "self"} {
		ch, err := f.s.AddMemberTree(f.ctx, "alice", root, "bob", RoleViewer, withSubs)
		if err != nil {
			t.Fatal(err)
		}
		if root == "c1" && changedIDs(ch.Subprojects) != "c2" {
			t.Fatalf("c1: %s", changedIDs(ch.Subprojects))
		}
		if root == "self" && changedIDs(ch.Subprojects) != "" {
			t.Fatalf("self: %s", changedIDs(ch.Subprojects))
		}
	}
}

func TestSubprojectsSkipDeletedKeepArchived(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	f.apply("alice", "A", f.op("project", "y", "deleted_at", `9`), f.op("project", "x", "archived", `true`))
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleEditor, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := changedIDs(ch.Subprojects); got != "x" {
		t.Fatalf("changed = %s, want x (y deleted, z below it)", got)
	}
	if f.isShared("y") || f.isShared("z") {
		t.Fatal("a deleted subtree was shared")
	}
}

// Each sub-project is authorized and refused on its own: a refused one is
// rolled back, the others stay.
func TestSubprojectsRefusalsRollBackOnlyThatSubproject(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	// Bob holds a copy with the id y, written before entity-id-ownership:
	// sharing y would hand it over.
	f.legacyWrite("bob", PersonalScope("bob"), f.op("project", "y", "name", `"Bob's y"`))
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "p", "carol", RoleEditor, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := skippedIDs(ch.Subprojects); got != "y:project_id_conflict" {
		t.Fatalf("skipped = %s", got)
	}
	if got := changedIDs(ch.Subprojects); got != "x,z" {
		t.Fatalf("changed = %s", got)
	}
	if f.isShared("y") || f.role("carol", "y") != "" {
		t.Fatal("y was shared")
	}
	if got := f.roleMap("carol", "p", "x", "z"); got != "p:editor x:editor z:editor" {
		t.Fatalf("carol: %s", got)
	}
}

// A sub-project in a created workspace the person is not in is skipped and
// stays unshared.
func TestSubprojectsNotInWorkspace(t *testing.T) {
	t.Parallel()
	f := newDir(t)
	f.apply("alice", "A", f.op("project", "x", "name", `"x"`), f.op("project", "x", "parent_id", `"p"`),
		f.op("project", "x", "workspace_id", fmt.Sprintf("%q", f.ws)))
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleEditor, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := skippedIDs(ch.Subprojects); got != "x:not_in_workspace" {
		t.Fatalf("skipped = %s", got)
	}
	if f.isShared("x") {
		t.Fatal("x was shared")
	}
}

// An account with end-to-end encryption shares only sub-projects that are
// shared already.
func TestSubprojectsKeepUnshared(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	if _, err := f.s.AddMember(f.ctx, "alice", "x", "carol", RoleViewer); err != nil {
		t.Fatal(err)
	}
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleEditor, TreeOptions{Subprojects: true, KeepUnshared: true})
	if err != nil {
		t.Fatal(err)
	}
	if changedIDs(ch.Subprojects) != "x" || skippedIDs(ch.Subprojects) != "y:encrypted,z:encrypted" {
		t.Fatalf("changed %s skipped %s", changedIDs(ch.Subprojects), skippedIDs(ch.Subprojects))
	}
	if f.isShared("y") || f.isShared("z") {
		t.Fatal("an unshared sub-project was shared")
	}
}

func TestSubprojectsAddedLaterStayPrivate(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	if _, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleEditor, withSubs); err != nil {
		t.Fatal(err)
	}
	f.apply("alice", "A", f.op("project", "w", "name", `"w"`), f.op("project", "w", "parent_id", `"p"`))
	if f.isShared("w") || f.role("bob", "w") != "" || f.field("bob", "project", "w", "name") != "<none>" {
		t.Fatal("a sub-project created later was shared")
	}
}

func TestSubprojectsGroupGrants(t *testing.T) {
	t.Parallel()
	f := newDirTree(t)
	g, _, _ := f.s.CreateGroup(f.ctx, "alice", f.ws, "Adults")
	f.must(f.s.SetGroupMember(f.ctx, "alice", f.ws, g.ID, "bob", true))
	f.must(f.s.SetGroupMember(f.ctx, "alice", f.ws, g.ID, "carol", true))
	if _, err := f.s.SetGroupGrant(f.ctx, "alice", "x", g.ID, RoleAdmin, true); err != nil {
		t.Fatal(err)
	}
	gc, err := f.s.SetGroupGrantTree(f.ctx, "alice", "p", g.ID, RoleEditor, true, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if changedIDs(gc.Subprojects) != "y,z" || skippedIDs(gc.Subprojects) != "x:already_member" {
		t.Fatalf("changed %s skipped %s", changedIDs(gc.Subprojects), skippedIDs(gc.Subprojects))
	}
	if gc.From != "" || gc.To != RoleEditor {
		t.Fatalf("Home's grant %q -> %q", gc.From, gc.To)
	}
	if got := f.roleMap("carol", "p", "x", "y", "z"); got != "p:editor x:admin y:editor z:editor" {
		t.Fatalf("carol: %s", got)
	}
	// Bob also holds a direct grant on z: removing the group leaves it.
	if _, err := f.s.AddMember(f.ctx, "alice", "z", "bob", RoleViewer); err != nil {
		t.Fatal(err)
	}
	gc, err = f.s.SetGroupGrantTree(f.ctx, "alice", "p", g.ID, "", false, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if changedIDs(gc.Subprojects) != "x,y,z" {
		t.Fatalf("removal changed %s", changedIDs(gc.Subprojects))
	}
	if got := f.roleMap("bob", "p", "x", "y", "z"); got != "p:- x:- y:- z:viewer" {
		t.Fatalf("bob: %s", got)
	}
	// Changing a role stays per project.
	if _, err := f.s.SetGroupGrantTree(f.ctx, "alice", "p", g.ID, RoleEditor, true, TreeOptions{}); err != nil {
		t.Fatal(err)
	}
	gc, err = f.s.SetGroupGrantTree(f.ctx, "alice", "p", g.ID, RoleViewer, false, withSubs)
	if err != nil || gc.Subprojects != nil {
		t.Fatalf("role change: %+v %v", gc, err)
	}
}

// An admin of Home who is a viewer of a sub-project cannot grant a group there.
func TestSubprojectsGroupGrantForbiddenOnSubproject(t *testing.T) {
	t.Parallel()
	f := newDirTree(t)
	g, _, _ := f.s.CreateGroup(f.ctx, "alice", f.ws, "Adults")
	f.must(f.s.SetGroupMember(f.ctx, "alice", f.ws, g.ID, "carol", true))
	f.add("alice", "bob", RoleAdmin)
	if _, err := f.s.AddMember(f.ctx, "alice", "x", "bob", RoleViewer); err != nil {
		t.Fatal(err)
	}
	gc, err := f.s.SetGroupGrantTree(f.ctx, "bob", "p", g.ID, RoleEditor, true, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if changedIDs(gc.Subprojects) != "" || skippedIDs(gc.Subprojects) != "x:forbidden" {
		t.Fatalf("changed %s skipped %s", changedIDs(gc.Subprojects), skippedIDs(gc.Subprojects))
	}
	if got := f.roleMap("carol", "p", "x"); got != "p:editor x:-" {
		t.Fatalf("carol: %s", got)
	}
}

// Project invite links stay single-project (AddMemberTx).
func TestSubprojectsInviteLinksStaySingleProject(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	tx, err := f.s.db.BeginTx(f.ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	ch, err := f.s.AddMemberTx(f.ctx, tx, "alice", "p", "bob", RoleViewer)
	if err != nil || ch.Subprojects != nil {
		t.Fatalf("link: %+v %v", ch, err)
	}
	if err := tx.Commit(); err != nil {
		t.Fatal(err)
	}
	if got := f.roleMap("bob", "p", "x"); got != "p:viewer x:-" {
		t.Fatalf("bob: %s", got)
	}
}

// Bob, an admin of alice's x, cannot hang x under a project he cannot see
// (design D9): alice's private "secret", or a shared project he is not in.
// Otherwise alice sharing "secret" with its sub-projects would hand x out.
func TestSubprojectsParentMustBeVisibleToTheAuthor(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	if _, err := f.s.AddMember(f.ctx, "alice", "x", "bob", RoleAdmin); err != nil {
		t.Fatal(err)
	}
	if _, err := f.s.AddMember(f.ctx, "alice", "y", "carol", RoleEditor); err != nil {
		t.Fatal(err)
	}
	for _, parent := range []string{"secret", "y"} {
		res := f.apply("bob", "B", f.op("project", "x", "parent_id", `"`+parent+`"`))
		if len(res.Rejected) != 1 || res.Rejected[0].Reason != ReasonForbidden {
			t.Fatalf("graft under %s: %+v", parent, res.Rejected)
		}
	}
	if got := f.field("alice", "project", "x", "parent_id"); got != `"p"` {
		t.Fatalf("x's parent = %s", got)
	}
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "secret", "carol", RoleEditor, withSubs)
	if err != nil || changedIDs(ch.Subprojects) != "" || f.role("carol", "x") != "" {
		t.Fatalf("secret's tree: %+v %v", ch.Subprojects, err)
	}
	// What bob can see is fine: his own project, the value already there, none.
	f.apply("bob", "B", f.op("project", "bp", "name", `"Bob's"`))
	for _, parent := range []string{`"bp"`, `"bp"`, `null`, `"p-not-synced-yet"`} {
		if res := f.apply("bob", "B", f.op("project", "x", "parent_id", parent)); len(res.Rejected) != 0 {
			t.Fatalf("parent %s refused: %+v", parent, res.Rejected)
		}
	}
	// A member of Home may file a project of their own under it.
	f.add("alice", "carol", RoleEditor)
	if res := f.apply("carol", "C", f.op("project", "cl", "name", `"cl"`), f.op("project", "cl", "parent_id", `"p"`)); len(res.Rejected) != 0 {
		t.Fatalf("carol's sub-project refused: %+v", res.Rejected)
	}
}

// An edge written before the check, or by someone who has lost access since,
// is not followed when the sub-project's owner cannot see the parent.
func TestSubprojectsIgnoreGraftedEdges(t *testing.T) {
	t.Parallel()
	f := newTree(t)
	f.apply("bob", "B", f.op("project", "bp", "name", `"Bob's"`))
	if _, err := f.s.AddMember(f.ctx, "bob", "bp", "alice", RoleAdmin); err != nil {
		t.Fatal(err)
	}
	f.legacyWrite("bob", ProjectScope("bp"), f.op("project", "bp", "parent_id", `"p"`))
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "p", "carol", RoleEditor, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if got := changedIDs(ch.Subprojects); got != "x,y,z" {
		t.Fatalf("changed = %s, want x,y,z", got)
	}
	if f.role("carol", "bp") != "" {
		t.Fatal("bob's project was shared through an edge he never drew")
	}
}

// One change reaches at most MaxSubprojects sub-projects; the rest are
// reported with SkipLimit and left as they are (design D10).
func TestSubprojectsLimit(t *testing.T) {
	t.Parallel()
	f := newSharing(t)
	var ops []Op
	for i := range MaxSubprojects + 2 {
		id := fmt.Sprintf("s%03d", i)
		ops = append(ops, f.op("project", id, "name", `"s"`), f.op("project", id, "parent_id", `"p"`))
	}
	f.apply("alice", "A", ops...)
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleViewer, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if n := len(ch.Subprojects.Changed); n != MaxSubprojects {
		t.Fatalf("changed %d", n)
	}
	want := fmt.Sprintf("s%03d:limit,s%03d:limit", MaxSubprojects, MaxSubprojects+1)
	if got := skippedIDs(ch.Subprojects); got != want {
		t.Fatalf("skipped = %s, want %s", got, want)
	}
	if f.role("bob", "s199") != RoleViewer || f.role("bob", "s200") != "" {
		t.Fatal("limit not applied in walk order")
	}
}

// A sub-project created under a project of a created workspace carries no
// workspace_id of its own (the web app writes none: it follows its parent).
// It still belongs to that workspace, so its directory's people and groups
// can be added to it (#2596).
func TestSubprojectsInheritTheWorkspace(t *testing.T) {
	t.Parallel()
	f := newDir(t)
	f.join("bob", "carol")
	f.apply("alice", "A", f.op("project", "p", "name", `"p"`), f.op("project", "p", "workspace_id", fmt.Sprintf("%q", f.ws)),
		f.op("project", "x", "name", `"x"`), f.op("project", "x", "parent_id", `"p"`),
		f.op("project", "y", "name", `"y"`), f.op("project", "y", "parent_id", `"x"`))
	g, _, _ := f.s.CreateGroup(f.ctx, "alice", f.ws, "Adults")
	f.must(f.s.SetGroupMember(f.ctx, "alice", f.ws, g.ID, "carol", true))
	if _, err := f.s.SetGroupGrant(f.ctx, "alice", "p", g.ID, RoleEditor, true); err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{"x", "y"} {
		if in, err := f.s.InClosedWorkspace(f.ctx, id); err != nil || !in {
			t.Fatalf("%s in the workspace: %v %v", id, in, err)
		}
	}
	if _, err := f.s.AddMember(f.ctx, "alice", "y", "bob", RoleViewer); err != nil {
		t.Fatalf("adding a workspace member to a grandchild: %v", err)
	}
	if _, err := f.s.SetGroupGrant(f.ctx, "alice", "x", g.ID, RoleViewer, true); err != nil {
		t.Fatalf("granting a workspace group on a sub-project: %v", err)
	}
	if _, err := f.s.AddMember(f.ctx, "alice", "x", "dan", RoleViewer); !errors.Is(err, ErrNotInWorkspace) {
		t.Fatalf("someone outside the workspace: %v", err)
	}
	// Sharing the parent with its sub-projects reaches them too.
	ch, err := f.s.AddMemberTree(f.ctx, "alice", "p", "bob", RoleEditor, withSubs)
	if err != nil {
		t.Fatal(err)
	}
	if changedIDs(ch.Subprojects) != "x,y" || skippedIDs(ch.Subprojects) != "" {
		t.Fatalf("changed %s skipped %s", changedIDs(ch.Subprojects), skippedIDs(ch.Subprojects))
	}
}

// A sub-project of a project in the default workspace stays outside every
// created workspace.
func TestSubprojectsOfTheDefaultWorkspace(t *testing.T) {
	t.Parallel()
	f := newDir(t)
	f.apply("alice", "A", f.op("project", "x", "name", `"x"`), f.op("project", "x", "parent_id", `"p"`))
	if in, err := f.s.InClosedWorkspace(f.ctx, "x"); err != nil || in {
		t.Fatalf("x in a created workspace: %v %v", in, err)
	}
}

// A sub-project whose own workspace_id is null stays in the default workspace,
// and a cycle of parents ends.
func TestSubprojectsWorkspaceEdges(t *testing.T) {
	t.Parallel()
	f := newDir(t)
	f.apply("alice", "A", f.op("project", "p", "name", `"p"`), f.op("project", "p", "workspace_id", fmt.Sprintf("%q", f.ws)),
		f.op("project", "x", "name", `"x"`), f.op("project", "x", "parent_id", `"p"`), f.op("project", "x", "workspace_id", `null`),
		f.op("project", "c1", "name", `"c1"`), f.op("project", "c1", "parent_id", `"c2"`),
		f.op("project", "c2", "name", `"c2"`), f.op("project", "c2", "parent_id", `"c1"`))
	for _, id := range []string{"x", "c1"} {
		if in, err := f.s.InClosedWorkspace(f.ctx, id); err != nil || in {
			t.Fatalf("%s in a created workspace: %v %v", id, in, err)
		}
	}
}
