package sync

import (
	"context"
	"fmt"
	"testing"
)

// BenchmarkRecomputeGroupChange measures one group change at the limits
// (OpenSpec change workspaces, task 2.6): a group of 100 members on 50
// projects gains and loses one member, which recomputes all 50 projects.
func BenchmarkRecomputeGroupChange(b *testing.B) {
	s := newTestService(b)
	ctx := context.Background()
	exec := func(q string, args ...any) {
		if _, err := s.db.Exec(q, args...); err != nil {
			b.Fatal(err)
		}
	}
	for i := range 102 {
		exec(`INSERT INTO users(id,email,name,password_hash,created_at) VALUES(?,?,?,'h',1)`, fmt.Sprintf("u%03d", i), fmt.Sprintf("u%d@x.y", i), "U")
	}
	w, err := s.CreateWorkspace(ctx, "u000", WorkspaceInput{Name: new("Big")})
	if err != nil {
		b.Fatal(err)
	}
	for i := 1; i <= 101; i++ {
		if _, err := s.AddWorkspaceMember(ctx, "u000", w.ID, fmt.Sprintf("u%03d", i), WorkspaceMember); err != nil {
			b.Fatal(err)
		}
	}
	g, _, err := s.CreateGroup(ctx, "u000", w.ID, "All")
	if err != nil {
		b.Fatal(err)
	}
	for i := 1; i <= 99; i++ {
		if _, err := s.SetGroupMember(ctx, "u000", w.ID, g.ID, fmt.Sprintf("u%03d", i), true); err != nil {
			b.Fatal(err)
		}
	}
	for p := range 50 {
		id := fmt.Sprintf("p%02d", p)
		ops := []Op{
			{ID: id + "-n", Entity: "project", EntityID: id, Field: "name", Value: []byte(`"P"`), TS: 1, Device: "d"},
			{ID: id + "-w", Entity: "project", EntityID: id, Field: "workspace_id", Value: []byte(fmt.Sprintf("%q", w.ID)), TS: 1, Device: "d"},
		}
		if _, err := s.Apply(ctx, "u000", ops); err != nil {
			b.Fatal(err)
		}
		if _, err := s.SetGroupGrant(ctx, "u000", id, g.ID, RoleEditor, true); err != nil {
			b.Fatal(err)
		}
	}
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		// The 100th member joins and leaves: two recomputations of 50 projects.
		if _, err := s.SetGroupMember(ctx, "u000", w.ID, g.ID, "u100", i%2 == 0); err != nil {
			b.Fatal(err)
		}
	}
}

// BenchmarkShareSubprojects measures sharing a three-level tree of 50
// projects with its sub-projects and removing the person again
// (share-sub-projects, design "Risks"). The first add shares all 50.
func BenchmarkShareSubprojects(b *testing.B) {
	s := newTestService(b)
	ctx := context.Background()
	for _, u := range []string{"a", "b"} {
		if _, err := s.db.Exec(`INSERT INTO users(id,email,name,password_hash,created_at) VALUES(?,?,?,'h',1)`, u, u+"@x.y", u); err != nil {
			b.Fatal(err)
		}
	}
	// root, 7 children, 6 grandchildren each: 1 + 7 + 42 = 50.
	var ops []Op
	add := func(id, parent string) {
		ops = append(ops, Op{ID: id + "-n", Entity: "project", EntityID: id, Field: "name", Value: []byte(`"P"`), TS: 1, Device: "d"})
		if parent != "" {
			ops = append(ops, Op{ID: id + "-p", Entity: "project", EntityID: id, Field: "parent_id", Value: []byte(fmt.Sprintf("%q", parent)), TS: 1, Device: "d"})
		}
	}
	add("root", "")
	for c := range 7 {
		child := fmt.Sprintf("c%d", c)
		add(child, "root")
		for g := range 6 {
			add(fmt.Sprintf("%s-%d", child, g), child)
		}
	}
	if _, err := s.Apply(ctx, "a", ops); err != nil {
		b.Fatal(err)
	}
	opts := TreeOptions{Subprojects: true}
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		ch, err := s.AddMemberTree(ctx, "a", "root", "b", RoleEditor, opts)
		if err != nil || len(ch.Subprojects.Changed) != 49 {
			b.Fatalf("add: %v %v", ch.Subprojects, err)
		}
		if _, err := s.RemoveMemberTree(ctx, "a", "root", "b", opts); err != nil {
			b.Fatal(err)
		}
	}
}
