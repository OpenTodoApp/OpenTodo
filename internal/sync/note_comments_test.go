package sync

import "testing"

// note-passage-comments D1, D3: a comment on a passage of a standalone note
// lives in the note's scope, viewers may write and resolve, the note is fixed,
// and purging the note takes its comments.
func TestNotePassageComments(t *testing.T) {
	f := newSharing(t)
	noteComment := func(id, note, author string, extra ...Op) []Op {
		ops := []Op{
			f.op("comment", id, "note_id", mustJSON(note)),
			f.op("comment", id, "author_id", mustJSON(author)),
			f.op("comment", id, "body", `"Oak, please"`),
			f.op("comment", id, "parent_id", `null`),
			f.op("comment", id, "created_at", `1000`),
		}
		return append(ops, extra...)
	}
	ops := append([]Op{f.op("note", "n1", "title", `"Kitchen"`), f.op("note", "n1", "project_id", `"p"`)},
		noteComment("c1", "n1", "alice", f.op("comment", "c1", "anchor", mustJSON(`{"quote":"oak or stone","before":"top: ","after":""}`)))...)
	if res := f.apply("alice", "A", ops...); len(res.Rejected) != 0 {
		t.Fatalf("comment: %+v", res.Rejected)
	}
	f.add("alice", "carol", RoleViewer)
	if got := f.field("carol", "comment", "c1", "note_id"); got != `"n1"` {
		t.Fatalf("carol sees %s", got)
	}
	// A viewer replies and resolves the thread; she cannot edit alice's words.
	if res := f.apply("carol", "C", noteComment("c2", "n1", "carol", f.op("comment", "c2", "parent_id", `"c1"`))...); len(res.Rejected) != 0 {
		t.Fatalf("viewer reply: %+v", res.Rejected)
	}
	if res := f.apply("carol", "C", f.op("comment", "c1", "resolved_at", `5000`)); len(res.Rejected) != 0 {
		t.Fatalf("viewer resolve: %+v", res.Rejected)
	}
	if res := f.apply("carol", "C", f.op("comment", "c1", "anchor", `"{}"`)); len(res.Rejected) != 1 {
		t.Fatalf("viewer edited the passage: %+v", res)
	}
	// One parent, fixed; a note nobody can see is refused.
	if res := f.apply("alice", "A", append(noteComment("c3", "n1", "alice"), f.op("comment", "c3", "task_id", `"t1"`))...); len(res.Rejected) == 0 {
		t.Fatal("two parents accepted")
	}
	if res := f.apply("alice", "A", f.op("comment", "c1", "note_id", `"n2"`)); len(res.Rejected) != 1 {
		t.Fatalf("note changed: %+v", res)
	}
	if res := f.apply("bob", "B", noteComment("c4", "n1", "bob")...); len(res.Rejected) == 0 {
		t.Fatal("outsider commented")
	}
	// Purging the note purges its comments.
	f.apply("alice", "A", f.op("note", "n1", "deleted_at", `9000`))
	if _, err := f.s.Purge(f.ctx, "alice", "note", []string{"n1"}); err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{"c1", "c2"} {
		if got := f.field("alice", "comment", id, "body"); got != "<none>" {
			t.Fatalf("%s survived the purge: %s", id, got)
		}
	}
}
