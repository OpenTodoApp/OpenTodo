package agenttools

import "testing"

// TestAnytimeFollowsParent (OpenSpec change anytime-follows-parent): list_tasks
// with view anytime leaves out a subtask while a task above it is in Someday,
// starts later, is planned for a sector ahead or is blocked; it lists the
// subtasks of an available parent and the blocked parent itself.
func TestAnytimeFollowsParent(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.put("u1", "task", "blocker", map[string]any{"title": "Blocker", "due": map[string]any{"date": "2999-01-01"}, "created_at": 1})
	f.put("u1", "task", "someday", map[string]any{"title": "Someday", "start": "someday", "created_at": 1})
	f.put("u1", "task", "later", map[string]any{"title": "Later", "start": "2999-01-01", "created_at": 1})
	f.put("u1", "task", "ahead", map[string]any{"title": "Ahead", "sector": "2999-Q1", "created_at": 1})
	f.put("u1", "task", "blocked", map[string]any{"title": "Blocked", "blocked_by": []string{"blocker"}, "created_at": 1})
	f.put("u1", "task", "dated", map[string]any{"title": "Dated", "due": map[string]any{"date": "2999-01-01"}, "created_at": 1})
	f.put("u1", "task", "deadline", map[string]any{"title": "Deadline", "deadline": "2999-01-01", "created_at": 1})
	f.put("u1", "task", "free", map[string]any{"title": "Free", "created_at": 1})
	for _, p := range []string{"someday", "later", "ahead", "blocked", "dated", "deadline", "free"} {
		f.put("u1", "task", p+"-sub", map[string]any{"title": p + " sub", "parent_id": p, "created_at": 1})
	}
	f.put("u1", "task", "deep", map[string]any{"title": "Deep", "parent_id": "someday-sub", "created_at": 1})
	out := f.mustCall(c, "list_tasks", map[string]any{"view": "anytime"})
	got := map[string]bool{}
	for _, task := range out["tasks"].([]taskOut) {
		got[task.ID] = true
	}
	want := map[string]bool{"blocked": true, "free": true, "free-sub": true}
	if len(got) != len(want) {
		t.Fatalf("anytime lists %v, want %v", got, want)
	}
	for id := range want {
		if !got[id] {
			t.Fatalf("anytime lists %v, want %v", got, want)
		}
	}
}
