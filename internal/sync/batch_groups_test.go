package sync

import "testing"

// A new child of a shared project is placed from the request that first
// carries it: by its project_id in that request, or in the author's personal
// scope without one. The server cannot know a project it was not told, so a
// device sends every queued op of one entity in one request
// (web/src/lib/outboxBatches.ts, OpenSpec change sync-batch-groups).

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

func TestNewSharedChildSplitAcrossRequests(t *testing.T) {
	t.Parallel()
	for _, entity := range []string{"task", "section", "field", "note", "rule"} {
		t.Run(entity, func(t *testing.T) {
			t.Parallel()
			f := newSharing(t)
			f.add("alice", "bob", RoleEditor)
			ops := f.childCreate(entity, "c1")

			// The first request ends after the name: the child is placed
			// without a project, and the rest of it is refused.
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
				t.Fatalf("bob sees project_id %s of a child placed in alice's scope", got)
			}
		})
	}
}

func TestNewSharedChildInOneRequest(t *testing.T) {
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
