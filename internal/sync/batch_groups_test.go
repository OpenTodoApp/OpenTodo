package sync

import "testing"

// An entity is placed by the request that first carries it: a new child of
// a project goes to the scope that request's project_id names, the author's
// personal scope when it names none, and keeps that scope. Devices send every
// queued op of one entity in one request (web/src/lib/outboxBatches.ts,
// OpenSpec change sync-batch-groups).

// childCreate is the creation of one child of project "p", with the field
// that names it first, as a device's outbox holds it.
func (f *sharingFixture) childCreate(entity, id string) []Op {
	name := "name"
	if entity == "task" || entity == "note" {
		name = "title"
	}
	return []Op{
		f.op(entity, id, name, `"New"`),
		f.op(entity, id, "project_id", `"p"`),
		f.op(entity, id, "position", `1`),
		f.op(entity, id, "deleted_at", `null`),
	}
}

// TestNewSharedChildPlacementByFirstRequest: a request without the child's
// project_id places it in the author's scope, and a later project_id keeps it
// there (scope_change) with the rest of that request's ops for it.
func TestNewSharedChildPlacementByFirstRequest(t *testing.T) {
	t.Parallel()
	for _, entity := range []string{"task", "section", "field", "note", "rule"} {
		t.Run(entity, func(t *testing.T) {
			t.Parallel()
			f := newSharing(t)
			f.add("alice", "bob", RoleEditor)
			ops := f.childCreate(entity, "c1")
			if r := f.apply("alice", "A", ops[0]); len(r.Rejected) != 0 {
				t.Fatalf("first request refused: %v", rejectedIDs(r))
			}
			if got := f.scopesOf(entity, "c1"); len(got) != 1 || got[0] != PersonalScope("alice") {
				t.Fatalf("placed in %v, want alice's personal scope", got)
			}
			r := f.apply("alice", "A", ops[1:]...)
			if len(r.Rejected) != len(ops)-1 {
				t.Fatalf("second request: rejected %v, want every op as scope_change", rejectedIDs(r))
			}
			for _, rej := range r.Rejected {
				if rej.Reason != ReasonScopeChange {
					t.Fatalf("rejected %s, want %s", rej.Reason, ReasonScopeChange)
				}
			}
			if got := f.field("bob", entity, "c1", "project_id"); got != "<none>" {
				t.Fatalf("bob reads project_id %s of an entity in alice's scope", got)
			}
		})
	}
}

// TestNewSharedChildPlacementInOneRequest: with its project_id in the same
// request, in any order, the child is placed in the shared project.
func TestNewSharedChildPlacementInOneRequest(t *testing.T) {
	t.Parallel()
	for _, entity := range []string{"task", "section", "field", "note", "rule"} {
		t.Run(entity, func(t *testing.T) {
			t.Parallel()
			f := newSharing(t)
			f.add("alice", "bob", RoleEditor)
			ops := f.childCreate(entity, "c1")
			// Order inside a request does not matter: project_id last.
			ops[1], ops[3] = ops[3], ops[1]
			if r := f.apply("alice", "A", ops...); len(r.Rejected) != 0 {
				t.Fatalf("refused: %v", rejectedIDs(r))
			}
			if got := f.scopesOf(entity, "c1"); len(got) != 1 || got[0] != ProjectScope("p") {
				t.Fatalf("placed in %v, want the shared project's scope", got)
			}
			if got := f.field("bob", entity, "c1", "project_id"); got != `"p"` {
				t.Fatalf("bob sees project_id %s, want \"p\"", got)
			}
		})
	}
}

// Once placed with its project, a child's later ops may come in any request.
func TestSharedChildLaterOpsInAnotherRequest(t *testing.T) {
	t.Parallel()
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	ops := f.childCreate("section", "c1")
	if r := f.apply("alice", "A", ops[:2]...); len(r.Rejected) != 0 {
		t.Fatalf("first request refused: %v", rejectedIDs(r))
	}
	if r := f.apply("alice", "A", ops[2:]...); len(r.Rejected) != 0 {
		t.Fatalf("second request refused: %v", rejectedIDs(r))
	}
	if got := f.field("bob", "section", "c1", "position"); got != `1` {
		t.Fatalf("bob sees position %s, want 1", got)
	}
}
