package sync

import (
	"fmt"
	"slices"
	"strings"
	"testing"
)

// outcome sums up an apply: how many ops were stored, discarded as duplicates,
// and refused, by reason.
func outcome(res ApplyResult) string {
	var reasons []string
	for _, r := range res.Rejected {
		reasons = append(reasons, r.Reason)
	}
	slices.Sort(reasons)
	return fmt.Sprintf("applied=%d dup=%d rejected=%s", res.Applied, res.Duplicates, strings.Join(reasons, ","))
}

// TestTaskChildPlacement pins how the authored children of a task (comments,
// attachments, time entries) are placed and refused: by the submitter's own
// child, someone else's, a child of a purged task, of a task in a scope the
// submitter cannot see, of an unknown task or of one created in the same batch,
// and with a forged author.
func TestTaskChildPlacement(t *testing.T) {
	t.Parallel()
	kinds := []struct {
		entity, editField, editValue string
		create                       func(f *sharingFixture, id, task, author string) []Op
		// viewerCreates: whether a viewer may create one (a time entry is work on the task).
		viewerCreates bool
	}{
		{"comment", "body", `"edited"`, func(f *sharingFixture, id, task, author string) []Op {
			return f.commentOps(id, task, author, "hello")
		}, true},
		{"attachment", "name", `"renamed.png"`, func(f *sharingFixture, id, task, author string) []Op {
			return f.attachmentOps(id, task, author, 10)
		}, true},
		{"time_entry", "note", `"edited"`, func(f *sharingFixture, id, task, author string) []Op {
			return f.entryOps(id, task, author, 1760950800000, 1760954400000)
		}, false},
	}
	all := func(n int) string { return fmt.Sprintf("applied=%d dup=0 rejected=", n) }
	refused := func(n int, reason string) string {
		return fmt.Sprintf("applied=0 dup=0 rejected=%s", strings.TrimSuffix(strings.Repeat(reason+",", n), ","))
	}
	for _, k := range kinds {
		cases := []struct {
			name string
			run  func(f *sharingFixture) (got, want string)
		}{
			{"own child created and edited", func(f *sharingFixture) (string, string) {
				ops := k.create(f, "c1", "t1", "bob")
				if got := outcome(f.apply("bob", "B", ops...)); got != all(len(ops)) {
					return "create: " + got, "create: " + all(len(ops))
				}
				return outcome(f.apply("bob", "B", f.op(k.entity, "c1", k.editField, k.editValue))), all(1)
			}},
			{"someone else's child edited", func(f *sharingFixture) (string, string) {
				f.apply("alice", "A", k.create(f, "c1", "t1", "alice")...)
				return outcome(f.apply("bob", "B", f.op(k.entity, "c1", k.editField, k.editValue))), refused(1, ReasonForbidden)
			}},
			{"someone else's child removed by the owner", func(f *sharingFixture) (string, string) {
				f.apply("bob", "B", k.create(f, "c1", "t1", "bob")...)
				return outcome(f.apply("alice", "A", f.op(k.entity, "c1", "deleted_at", `9000`))), all(1)
			}},
			{"author fixed after creation", func(f *sharingFixture) (string, string) {
				f.apply("bob", "B", k.create(f, "c1", "t1", "bob")...)
				field := "author_id"
				if k.entity == "time_entry" {
					field = "user_id"
				}
				return outcome(f.apply("bob", "B", f.op(k.entity, "c1", field, `"alice"`))), refused(1, ReasonForbidden)
			}},
			{"child of a purged task", func(f *sharingFixture) (string, string) {
				f.apply("alice", "A", f.op("task", "inbox", "deleted_at", `8000`))
				if _, err := f.s.Purge(f.ctx, "alice", "task", []string{"inbox"}); err != nil {
					f.t.Fatal(err)
				}
				ops := k.create(f, "c1", "inbox", "alice")
				return outcome(f.apply("alice", "A", ops...)), fmt.Sprintf("applied=0 dup=%d rejected=", len(ops))
			}},
			{"child of a task in another scope", func(f *sharingFixture) (string, string) {
				ops := k.create(f, "c1", "inbox", "bob")
				return outcome(f.apply("bob", "B", ops...)), refused(len(ops), ReasonForbidden)
			}},
			{"child of an unknown task", func(f *sharingFixture) (string, string) {
				ops := k.create(f, "c1", "nope", "bob")
				return outcome(f.apply("bob", "B", ops...)), refused(len(ops), ReasonForbidden)
			}},
			{"child of a task in the same batch", func(f *sharingFixture) (string, string) {
				ops := append([]Op{f.op("task", "tn", "title", `"New"`), f.op("task", "tn", "project_id", `null`)}, k.create(f, "c1", "tn", "bob")...)
				return outcome(f.apply("bob", "B", ops...)), all(len(ops))
			}},
			{"child of a task created in the same batch in a project the submitter is not in", func(f *sharingFixture) (string, string) {
				shareSecret(f)
				ops := append([]Op{f.op("task", "tn", "title", `"New"`), f.op("task", "tn", "project_id", `"secret"`)}, k.create(f, "c1", "tn", "bob")...)
				return outcome(f.apply("bob", "B", ops...)), refused(len(ops), ReasonForbidden)
			}},
			{"forged author", func(f *sharingFixture) (string, string) {
				ops := k.create(f, "c1", "t1", "alice")
				return outcome(f.apply("bob", "B", ops...)), refused(len(ops), ReasonForbidden)
			}},
			{"viewer creates", func(f *sharingFixture) (string, string) {
				ops := k.create(f, "c1", "t1", "carol")
				want := refused(len(ops), ReasonForbidden)
				if k.viewerCreates {
					want = all(len(ops))
				}
				return outcome(f.apply("carol", "C", ops...)), want
			}},
		}
		for _, c := range cases {
			t.Run(k.entity+"/"+c.name, func(t *testing.T) {
				t.Parallel()
				f := newSharing(t)
				f.add("alice", "bob", RoleEditor)
				f.add("alice", "carol", RoleViewer)
				if got, want := c.run(f); got != want {
					t.Fatalf("got %s, want %s", got, want)
				}
			})
		}
	}
}

// shareSecret shares alice's project "secret" with carol; bob is not a member.
func shareSecret(f *sharingFixture) {
	f.t.Helper()
	if _, err := f.s.AddMember(f.ctx, "alice", "secret", "carol", RoleEditor); err != nil {
		f.t.Fatal(err)
	}
}

// TestChildIDAcrossKinds: a comment and an attachment may share an id; each is
// looked up and placed as its own kind, in one batch and across batches.
func TestChildIDAcrossKinds(t *testing.T) {
	t.Parallel()
	f := newSharing(t)
	f.add("alice", "bob", RoleEditor)
	// One batch: comment c1 on the shared task t1, attachment c1 on alice's private inbox task.
	ops := append(f.commentOps("c1", "t1", "alice", "hi"), f.attachmentOps("c1", "inbox", "alice", 10)...)
	if got, want := outcome(f.apply("alice", "A", ops...)), fmt.Sprintf("applied=%d dup=0 rejected=", len(ops)); got != want {
		t.Fatalf("one batch: got %s, want %s", got, want)
	}
	// Across batches: alice's attachment c2 is stored, then bob creates comment c2.
	f.apply("alice", "A", f.attachmentOps("c2", "inbox", "alice", 10)...)
	ops = f.commentOps("c2", "t1", "bob", "hello")
	if got, want := outcome(f.apply("bob", "B", ops...)), fmt.Sprintf("applied=%d dup=0 rejected=", len(ops)); got != want {
		t.Fatalf("comment after an attachment with its id: got %s, want %s", got, want)
	}
	for _, c := range []struct{ user, entity, id, field, want string }{
		{"bob", "comment", "c1", "body", `"hi"`},
		{"alice", "attachment", "c1", "name", `"photo.png"`},
		{"bob", "attachment", "c1", "name", "<none>"},
		{"bob", "comment", "c2", "body", `"hello"`},
		{"alice", "attachment", "c2", "name", `"photo.png"`},
		{"bob", "attachment", "c2", "name", "<none>"},
	} {
		if got := f.field(c.user, c.entity, c.id, c.field); got != c.want {
			t.Errorf("%s reads %s %s %s = %q, want %q", c.user, c.entity, c.id, c.field, got, c.want)
		}
	}
	// Each kind keeps its own author: bob edits his comment c2, not alice's attachment c2,
	// and alice edits her comment c1 and her attachment c1 in one batch.
	if got := outcome(f.apply("bob", "B", f.op("comment", "c2", "body", `"edited"`))); got != "applied=1 dup=0 rejected=" {
		t.Fatalf("bob edits his comment: %s", got)
	}
	if got := outcome(f.apply("bob", "B", f.op("attachment", "c2", "name", `"x.png"`))); got != "applied=0 dup=0 rejected="+ReasonForbidden {
		t.Fatalf("bob renames alice's attachment: %s", got)
	}
	if got := outcome(f.apply("alice", "A", f.op("comment", "c1", "body", `"edited"`), f.op("attachment", "c1", "name", `"y.png"`))); got != "applied=2 dup=0 rejected=" {
		t.Fatalf("alice edits both c1: %s", got)
	}
	// Each edit went to its own kind's scope: the attachment stays private.
	for _, c := range []struct{ user, entity, field, want string }{
		{"bob", "comment", "body", `"edited"`},
		{"alice", "attachment", "name", `"y.png"`},
		{"bob", "attachment", "name", "<none>"},
	} {
		if got := f.field(c.user, c.entity, "c1", c.field); got != c.want {
			t.Errorf("after the edits %s reads %s c1 %s = %q, want %q", c.user, c.entity, c.field, got, c.want)
		}
	}
}

// TestTallyPlacement pins where a new habit tally goes: its series task's
// scope, with the same refusals as a task's other children, and only for
// those who may complete the task.
func TestTallyPlacement(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name, user, series string
		want               func(n int) string
	}{
		{"series in a shared project", "bob", "t1", func(n int) string { return fmt.Sprintf("applied=%d dup=0 rejected=", n) }},
		{"viewer", "carol", "t1", func(n int) string {
			return "applied=0 dup=0 rejected=" + strings.TrimSuffix(strings.Repeat(ReasonForbidden+",", n), ",")
		}},
		{"series in another scope", "bob", "inbox", func(n int) string {
			return "applied=0 dup=0 rejected=" + strings.TrimSuffix(strings.Repeat(ReasonForbidden+",", n), ",")
		}},
		{"unknown series", "bob", "nope", func(n int) string {
			return "applied=0 dup=0 rejected=" + strings.TrimSuffix(strings.Repeat(ReasonForbidden+",", n), ",")
		}},
		{"purged series", "alice", "inbox", func(n int) string { return fmt.Sprintf("applied=0 dup=%d rejected=", n) }},
		{"series in the same batch", "bob", "tn", func(n int) string { return fmt.Sprintf("applied=%d dup=0 rejected=", n+2) }},
		{"series created in the same batch in a project the submitter is not in", "bob", "ts", func(n int) string {
			return "applied=0 dup=0 rejected=" + strings.TrimSuffix(strings.Repeat(ReasonForbidden+",", n+2), ",")
		}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			t.Parallel()
			f := newSharing(t)
			f.add("alice", "bob", RoleEditor)
			f.add("alice", "carol", RoleViewer)
			if c.name == "purged series" {
				f.apply("alice", "A", f.op("task", "inbox", "deleted_at", `8000`))
				if _, err := f.s.Purge(f.ctx, "alice", "task", []string{"inbox"}); err != nil {
					t.Fatal(err)
				}
			}
			ops := f.tallyOps("x1", c.series, "D", 1)
			n := len(ops)
			switch c.series {
			case "tn":
				ops = append([]Op{f.op("task", "tn", "title", `"New"`), f.op("task", "tn", "project_id", `null`)}, ops...)
			case "ts":
				shareSecret(f)
				ops = append([]Op{f.op("task", "ts", "title", `"New"`), f.op("task", "ts", "project_id", `"secret"`)}, ops...)
			}
			if got, want := outcome(f.apply(c.user, "D", ops...)), c.want(n); got != want {
				t.Fatalf("got %s, want %s", got, want)
			}
		})
	}
}
