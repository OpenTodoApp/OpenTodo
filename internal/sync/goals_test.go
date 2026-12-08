package sync

import (
	"context"
	"slices"
	"strings"
	"testing"
)

// goals 1.1: goal, goal_link, goal_metric_entry validation, personal-scope
// isolation, and per-field LWW convergence.
func TestGoalValidation(t *testing.T) {
	ok := [][3]string{
		{"goal", "title", `"Run a half marathon"`},
		{"goal", "title", `"` + strings.Repeat("é", 140) + `"`},
		{"goal", "title", `"enc:v1:` + strings.Repeat("A", 400) + `"`},
		{"goal", "start_date", `"2026-01-01"`},
		{"goal", "target_date", `"2026-06-30"`},
		{"goal", "pinned_to_today", `true`},
		{"goal", "counts_towards_parent", `true`},
		{"goal_link", "goal_id", `"g1"`},
		{"goal_link", "target_kind", `"habit"`},
		{"goal_link", "weight", `2`},
		{"goal_metric_entry", "date", `"2026-03-15"`},
		{"goal_metric_entry", "value", `72.5`},
		{"goal_metric_entry", "note", `"Morning weigh-in"`},
	}
	for _, tc := range ok {
		if err := Validate(op("x", tc[0], "id1", tc[1], tc[2], 100, "A")); err != nil {
			t.Errorf("%s.%s=%s refused: %v", tc[0], tc[1], tc[2], err)
		}
	}
	bad := [][3]string{
		{"goal", "title", `"   "`},
		{"goal", "title", `"` + strings.Repeat("x", 141) + `"`},
		{"goal", "title", `"line1\nline2"`},
		{"goal", "start_date", `"not-a-date"`},
		{"goal_metric_entry", "date", `"2026/03/15"`},
	}
	for _, tc := range bad {
		if err := Validate(op("x", tc[0], "id1", tc[1], tc[2], 100, "A")); err == nil {
			t.Errorf("%s.%s=%s accepted", tc[0], tc[1], tc[2])
		}
	}
}

func TestGoalIsPersonalAndConverges(t *testing.T) {
	ctx := context.Background()
	f := newSharing(t)
	f.add("alice", "bob", "editor")
	f.apply("alice", "A",
		f.op("goal", "g-a", "title", `"Run a half marathon"`),
		f.op("goal", "g-a", "start_date", `"2026-01-01"`),
		f.op("goal", "g-a", "target_date", `"2026-06-30"`),
		f.op("goal_link", "gl-a", "goal_id", `"g-a"`),
		f.op("goal_metric_entry", "gm-a", "goal_id", `"g-a"`),
	)
	ops, _ := f.pullAll("bob", "B", 0)
	for _, o := range ops {
		if o.Entity == "goal" || o.Entity == "goal_link" || o.Entity == "goal_metric_entry" {
			t.Fatalf("bob received a goal op: %+v", o)
		}
	}
	if res := f.apply("bob", "B", f.op("goal", "g-a", "title", `"Mine"`)); res.Applied != 0 {
		t.Fatalf("bob wrote alice's goal id: %+v", res)
	}
	if got := f.scopesOf("goal", "g-a"); !slices.Equal(got, []string{"user:alice"}) {
		t.Fatalf("goal lives in %v", got)
	}

	s := newTestService(t)
	mustApply(t, s, "u1", op("c1", "goal", "g1", "title", `"Run 10k"`, 100, "phone"))
	mustApply(t, s, "u1", op("c2", "goal", "g1", "pinned_to_today", `true`, 300, "phone"))
	mustApply(t, s, "u1", op("l1", "goal", "g1", "title", `"Run half marathon"`, 250, "laptop"))
	e, err := s.Get(ctx, "u1", "goal", "g1")
	if err != nil || e == nil {
		t.Fatal(e, err)
	}
	if string(e["title"]) != `"Run half marathon"` || string(e["pinned_to_today"]) != `true` {
		t.Fatalf("goal = %v", e)
	}
}
