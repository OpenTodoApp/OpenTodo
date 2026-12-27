package habits

import (
	"errors"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func TestAvoidPlanLog(t *testing.T) {
	row := entity(map[string]any{
		"id": "h1", "title": "No soda", "recurrence": "every day",
		"due": map[string]string{"date": "2026-11-10"}, "habit": true, "habit_mode": ModeAvoid,
		"completed_at": nil, "deleted_at": nil,
	})
	tasks := []opsync.Entity{row}

	// Logging a slip on today writes only the occurrence record (never moves series.due).
	writes, err := PlanLog("h1", row, tasks, "2026-11-14", LogSlipped, "party", 500, "2026-11-14")
	if err != nil {
		t.Fatalf("PlanLog slip: %v", err)
	}
	if len(writes) != 1 || writes[0].ID != opsync.OccurrenceID("h1", "2026-11-14") {
		t.Fatalf("writes = %+v", writes)
	}
	if string(writes[0].Patch["slipped"]) != "true" {
		t.Fatalf("expected slipped=true, got %s", writes[0].Patch["slipped"])
	}

	// Build-only states are refused on an avoidance habit.
	for _, bad := range []string{LogDone, LogTiny} {
		if _, err := PlanLog("h1", row, tasks, "2026-11-14", bad, "", 500, "2026-11-14"); !errors.Is(err, ErrInvalidState) {
			t.Fatalf("state %q: err = %v, want ErrInvalidState", bad, err)
		}
	}

	// Slipped is refused on a build habit.
	build := entity(map[string]any{
		"id": "h2", "title": "Read", "recurrence": "every day",
		"due": map[string]string{"date": "2026-11-14"}, "habit": true,
		"completed_at": nil, "deleted_at": nil,
	})
	if _, err := PlanLog("h2", build, []opsync.Entity{build}, "2026-11-14", LogSlipped, "", 500, "2026-11-14"); !errors.Is(err, ErrInvalidState) {
		t.Fatalf("build slipped: err = %v, want ErrInvalidState", err)
	}

	// View exposes mode="avoid" and KeptDaysOn counts completed clean days.
	v := View("h1", row, tasks, "2026-11-14", nil, Options{})
	if v.Mode != ModeAvoid || v.Streak != 4 || v.KeptDays != 4 || v.Pending || v.Overdue {
		t.Fatalf("unexpected view: %+v", v)
	}
}
