package agenttools

import (
	"encoding/json"
	"slices"
	"testing"
)

// TestKeptSubtasks (OpenSpec change keep-open-subtasks, design D5): an open
// subtask of a completed parent is left out of list_tasks, search_tasks,
// today_summary and the counts, is listed among the parent's subtasks by
// get_task and can still be written, and comes back when the parent reopens.
func TestKeptSubtasks(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	day := "2026-10-12"
	f.put("u1", "project", "p1", map[string]any{"name": "Trip"})
	f.task("u1", "trip", "Plan trip", map[string]any{"project_id": "p1", "completed_at": 1})
	f.task("u1", "hotel", "Book hotel", map[string]any{"project_id": "p1", "parent_id": "trip", "due": map[string]any{"date": day}})
	f.task("u1", "prices", "Compare hotel prices", map[string]any{"project_id": "p1", "parent_id": "hotel"})
	f.task("u1", "bags", "Pack bags", map[string]any{"project_id": "p1", "due": map[string]any{"date": day}})

	listed := func(tool string, args map[string]any) []string {
		return taskIDsOf(t, f.mustCall(c, tool, args))
	}
	if got := listed("list_tasks", map[string]any{"view": "today", "timezone": "UTC"}); !slices.Equal(got, []string{"bags"}) {
		t.Fatalf("today = %v", got)
	}
	if got := listed("list_tasks", map[string]any{"project_id": "p1", "include_completed": true}); slices.Contains(got, "hotel") || slices.Contains(got, "prices") || !slices.Contains(got, "trip") {
		t.Fatalf("project = %v", got)
	}
	if got := listed("search_tasks", map[string]any{"query": "hotel"}); len(got) != 0 {
		t.Fatalf("search = %v", got)
	}
	summary := f.mustCall(c, "today_summary", map[string]any{"timezone": "UTC"})
	raw, _ := json.Marshal(summary)
	var res struct {
		DueToday []struct {
			ID string `json:"id"`
		} `json:"due_today"`
	}
	_ = json.Unmarshal(raw, &res)
	if len(res.DueToday) != 1 || res.DueToday[0].ID != "bags" {
		t.Fatalf("today_summary due_today = %s", raw)
	}
	if n := openCount(t, f.mustCall(c, "list_projects", map[string]any{})); n != 1 {
		t.Fatalf("open_count = %d", n)
	}

	got := f.mustCall(c, "get_task", map[string]any{"id": "trip"})
	raw, _ = json.Marshal(got["subtasks"])
	var subs []struct {
		ID string `json:"id"`
	}
	_ = json.Unmarshal(raw, &subs)
	if len(subs) != 1 || subs[0].ID != "hotel" {
		t.Fatalf("subtasks = %s", raw)
	}
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "hotel", "title": "Book a hotel"}}})

	f.mustCall(c, "reopen_tasks", map[string]any{"ids": []string{"trip"}})
	if got := listed("list_tasks", map[string]any{"view": "today", "timezone": "UTC"}); !slices.Contains(got, "hotel") {
		t.Fatalf("today after reopen = %v", got)
	}
	if got := listed("search_tasks", map[string]any{"query": "hotel"}); !slices.Contains(got, "hotel") || !slices.Contains(got, "prices") {
		t.Fatalf("search after reopen = %v", got)
	}
}

func openCount(t *testing.T, out map[string]any) int {
	t.Helper()
	raw, _ := json.Marshal(out["projects"])
	var list []struct {
		ID        string `json:"id"`
		OpenCount int    `json:"open_count"`
	}
	if err := json.Unmarshal(raw, &list); err != nil {
		t.Fatal(err)
	}
	for _, p := range list {
		if p.ID == "p1" {
			return p.OpenCount
		}
	}
	return -1
}

// TestCompleteTasksCascade (keep-open-subtasks D4): complete_tasks completes a
// task's open subtasks at every depth by default, and only the task while the
// user keeps open subtasks.
func TestCompleteTasksCascade(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.task("u1", "trip", "Plan trip", nil)
	f.task("u1", "hotel", "Book hotel", map[string]any{"parent_id": "trip"})
	f.task("u1", "prices", "Compare prices", map[string]any{"parent_id": "hotel"})
	f.task("u1", "visa", "Visa", map[string]any{"parent_id": "trip", "completed_at": 5})
	f.mustCall(c, "complete_tasks", map[string]any{"ids": []string{"trip"}})
	for _, id := range []string{"trip", "hotel", "prices"} {
		if f.entity("u1", "task", id).Number("completed_at") == 0 {
			t.Fatalf("%s not completed", id)
		}
	}
	if f.entity("u1", "task", "visa").Number("completed_at") != 5 {
		t.Fatal("a completed subtask was written again")
	}

	f.mustCall(c, "reopen_tasks", map[string]any{"ids": []string{"trip", "hotel", "prices"}})
	f.put("u1", "user_prefs", "me", map[string]any{"complete_subtasks": "keep"})
	f.mustCall(c, "complete_tasks", map[string]any{"ids": []string{"trip"}})
	if f.entity("u1", "task", "trip").Number("completed_at") == 0 || f.entity("u1", "task", "hotel").Number("completed_at") != 0 {
		t.Fatal("keep: only the parent should be completed")
	}
}

// TestCompleteTasksRecurringChecklist (recurring-checklists D1): completing a
// repeating task that reopens its subtasks moves it on and reopens its completed
// subtasks, but not one with its own rule; without the flag they stay completed.
// update_tasks sets the flag.
func TestCompleteTasksRecurringChecklist(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.task("u1", "review", "Weekly review", map[string]any{"recurrence": "every week", "due": map[string]any{"date": "2026-11-02"}})
	f.task("u1", "inbox", "Empty the inbox", map[string]any{"parent_id": "review", "completed_at": 5})
	f.task("u1", "water", "Water plants", map[string]any{"parent_id": "review", "completed_at": 5, "recurrence": "every 3 days", "due": map[string]any{"date": "2026-11-02"}})
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "review", "reopen_subtasks": true}}})
	f.mustCall(c, "complete_tasks", map[string]any{"ids": []string{"review"}})
	if f.entity("u1", "task", "inbox").Number("completed_at") != 0 {
		t.Fatal("the completed subtask was not reopened")
	}
	if f.entity("u1", "task", "water").Number("completed_at") != 5 {
		t.Fatal("a subtask with its own rule was reopened")
	}
	f.mustCall(c, "complete_tasks", map[string]any{"ids": []string{"inbox"}})
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "review", "reopen_subtasks": false}}})
	f.mustCall(c, "complete_tasks", map[string]any{"ids": []string{"review"}})
	if f.entity("u1", "task", "inbox").Number("completed_at") == 0 {
		t.Fatal("without the flag the subtask should stay completed")
	}
}

// TestHabitAskByTools (habit-ask-amount): create_tasks and update_tasks take habit_ask.
func TestHabitAskByTools(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.task("u1", "med", "Meditate", map[string]any{"recurrence": "every day", "due": map[string]any{"date": "2026-11-02"}, "habit": true, "habit_amount": 5})
	f.mustCall(c, "update_tasks", map[string]any{"updates": []any{map[string]any{"id": "med", "habit_ask": true}}})
	if !f.entity("u1", "task", "med").Bool("habit_ask") {
		t.Fatal("habit_ask not set")
	}
}

// TestCompleteTasksCompletesParent (#3731): with user_prefs.complete_parent
// "auto", completing the last open subtask completes its parent, and the
// parent's parent when that was its last; a repeating parent stays open, and
// without the choice nothing above is written.
func TestCompleteTasksCompletesParent(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	f.task("u1", "trip", "Plan trip", nil)
	f.task("u1", "pack", "Pack", map[string]any{"parent_id": "trip"})
	f.task("u1", "charger", "Charger", map[string]any{"parent_id": "pack"})
	f.task("u1", "hotel", "Book hotel", map[string]any{"parent_id": "trip"})
	f.mustCall(c, "complete_tasks", map[string]any{"ids": []string{"hotel"}})
	if f.entity("u1", "task", "trip").Number("completed_at") != 0 {
		t.Fatal("by default the parent stays open")
	}
	f.mustCall(c, "reopen_tasks", map[string]any{"ids": []string{"hotel"}})

	f.put("u1", "user_prefs", "me", map[string]any{"complete_parent": "auto"})
	f.mustCall(c, "complete_tasks", map[string]any{"ids": []string{"hotel"}})
	if f.entity("u1", "task", "trip").Number("completed_at") != 0 {
		t.Fatal("a parent with an open subtask was completed")
	}
	f.mustCall(c, "complete_tasks", map[string]any{"ids": []string{"charger"}})
	for _, id := range []string{"charger", "pack", "trip"} {
		if f.entity("u1", "task", id).Number("completed_at") == 0 {
			t.Fatalf("%s not completed", id)
		}
	}

	f.task("u1", "review", "Weekly review", map[string]any{"recurrence": "every week", "due": map[string]any{"date": "2026-11-02"}})
	f.task("u1", "inbox", "Empty the inbox", map[string]any{"parent_id": "review"})
	f.mustCall(c, "complete_tasks", map[string]any{"ids": []string{"inbox"}})
	if f.entity("u1", "task", "review").Number("completed_at") != 0 {
		t.Fatal("a repeating parent was completed")
	}
}
