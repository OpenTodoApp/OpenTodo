package habits

import (
	"strings"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

func TestPlanLogOverdueLogsToday(t *testing.T) {
	row := entity(map[string]any{
		"id": "h1", "title": "Read", "recurrence": "every day",
		"due": map[string]string{"date": "2026-12-16"}, "habit": true,
		"completed_at": nil, "deleted_at": nil,
	})
	tasks := []opsync.Entity{row}

	// Logging today while overdue writes today's record and rolls past today.
	writes, err := PlanLog("h1", row, tasks, "2026-12-17", LogDone, "", 500, "2026-12-17")
	if err != nil {
		t.Fatalf("PlanLog today: %v", err)
	}
	if len(writes) != 2 {
		t.Fatalf("writes = %+v", writes)
	}
	if writes[0].ID != opsync.OccurrenceID("h1", "2026-12-17") {
		t.Fatalf("record id = %s, want today's occurrence", writes[0].ID)
	}
	if writes[1].ID != "h1" || !strings.Contains(string(writes[1].Patch["due"]), "2026-12-18") {
		t.Fatalf("series patch = %+v, want due 2026-12-18", writes[1].Patch)
	}

	// Logging the due date explicitly keeps occurrence semantics.
	writes, err = PlanLog("h1", row, tasks, "2026-12-16", LogDone, "", 500, "2026-12-17")
	if err != nil {
		t.Fatalf("PlanLog due date: %v", err)
	}
	if len(writes) == 0 || writes[0].ID != opsync.OccurrenceID("h1", "2026-12-16") {
		t.Fatalf("writes = %+v, want the 2026-12-16 occurrence", writes)
	}
}
