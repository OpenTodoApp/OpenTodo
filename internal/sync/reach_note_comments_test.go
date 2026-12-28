package sync

import (
	"context"
	"testing"
)

// agent-note-comments: a comment on a note's passage is in its note's
// workspace, so a request limited to one workspace reads and writes only the
// comments of that workspace's notes.
func TestReachPlacesNoteComments(t *testing.T) {
	ctx := context.Background()
	s := newTestService(t)
	if _, err := s.db.Exec(`INSERT INTO users(id,email,name,password_hash,created_at) VALUES('u1','u1@example.com','u1','h',1)`); err != nil {
		t.Fatal(err)
	}
	work, err := s.CreateWorkspace(ctx, "u1", WorkspaceInput{Name: new("Work")})
	if err != nil {
		t.Fatal(err)
	}
	w := `"` + work.ID + `"`
	if _, err := s.ApplyStrict(ctx, "u1", []Op{
		op("1", "project", "pw", "name", `"Work project"`, 1, "d"), op("2", "project", "pw", "workspace_id", w, 1, "d"),
		op("3", "project", "ph", "name", `"Home project"`, 1, "d"),
		op("4", "note", "nw", "title", `"Pitch"`, 1, "d"), op("5", "note", "nw", "project_id", `"pw"`, 1, "d"),
		op("6", "note", "nh", "title", `"Garden"`, 1, "d"), op("7", "note", "nh", "project_id", `"ph"`, 1, "d"),
		op("8", "comment", "cw", "note_id", `"nw"`, 1, "d"), op("9", "comment", "cw", "author_id", `"u1"`, 1, "d"), op("10", "comment", "cw", "body", `"too formal"`, 1, "d"),
		op("11", "comment", "ch", "note_id", `"nh"`, 1, "d"), op("12", "comment", "ch", "author_id", `"u1"`, 1, "d"), op("13", "comment", "ch", "body", `"roses?"`, 1, "d"),
	}); err != nil {
		t.Fatal(err)
	}
	ids := func(ctx context.Context) map[string]bool {
		list, err := s.List(ctx, "u1", "comment", false)
		if err != nil {
			t.Fatal(err)
		}
		out := map[string]bool{}
		for _, e := range list {
			out[e.String("id")] = true
		}
		return out
	}
	if got := ids(WithReach(ctx, []string{work.ID})); len(got) != 1 || !got["cw"] {
		t.Fatalf("work reach reads %v", got)
	}
	wss, err := s.Workspaces(ctx, "u1")
	if err != nil {
		t.Fatal(err)
	}
	def := ""
	for _, ws := range wss {
		if ws.Default {
			def = ws.ID
		}
	}
	if got := ids(WithReach(ctx, []string{def})); len(got) != 1 || !got["ch"] {
		t.Fatalf("default reach reads %v", got)
	}
	// Writes: resolving the home thread is out of the work reach; a reply in
	// the work note is in it.
	in := WithReach(ctx, []string{work.ID})
	if _, err := s.ApplyStrict(in, "u1", []Op{op("20", "comment", "ch", "resolved_at", `5`, 2, "d")}); err == nil {
		t.Fatal("resolved a comment of another workspace")
	}
	if _, err := s.ApplyStrict(in, "u1", []Op{op("21", "comment", "cw", "resolved_at", `5`, 2, "d")}); err != nil {
		t.Fatalf("resolve in reach: %v", err)
	}
	if _, err := s.ApplyStrict(in, "u1", []Op{
		op("22", "comment", "r1", "note_id", `"nh"`, 2, "d"), op("23", "comment", "r1", "author_id", `"u1"`, 2, "d"), op("24", "comment", "r1", "body", `"x"`, 2, "d"),
	}); err == nil {
		t.Fatal("replied on a note of another workspace")
	}
}
