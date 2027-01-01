package habits

import (
	"encoding/json"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// dueOf reads the date of a series patch's due.
func dueOf(t *testing.T, w Write) string {
	t.Helper()
	var d struct {
		Date string `json:"date"`
	}
	if err := json.Unmarshal(w.Patch["due"], &d); err != nil {
		t.Fatalf("due of %+v: %v", w, err)
	}
	return d.Date
}

// TestGapPlanLog (habit-gap D3): a habit counted from its last check-in logs any
// day up to today, and its series is due the rule's days after the latest one.
func TestGapPlanLog(t *testing.T) {
	const today = "2026-10-14"
	all := rows("every 2 days after completion", "2026-10-10", map[string]string{"2026-10-08": "done"}, nil)
	row := all[0]

	// Late: today is logged and the next one counts from today.
	w, err := PlanLog(series, row, all, today, LogDone, "", 500, today)
	if err != nil || len(w) != 2 || w[0].ID != opsync.OccurrenceID(series, today) || !w[0].Create || w[1].ID != series || dueOf(t, w[1]) != "2026-10-16" {
		t.Fatalf("today: %+v %v", w, err)
	}

	// A day in between, forgotten, moves the next one after it.
	w, err = PlanLog(series, row, all, "2026-10-12", LogTiny, "", 500, today)
	if err != nil || len(w) != 2 || string(w[0].Patch["tiny"]) != "true" || dueOf(t, w[1]) != today {
		t.Fatalf("a rest day: %+v %v", w, err)
	}

	// An older day changes the history only.
	w, err = PlanLog(series, row, all, "2026-10-05", LogDone, "", 500, today)
	if err != nil || len(w) != 1 {
		t.Fatalf("an older day: %+v %v", w, err)
	}

	// Clearing the only record leaves the habit due today.
	w, err = PlanLog(series, row, all, "2026-10-08", LogClear, "", 500, today)
	if err != nil || len(w) != 2 || w[0].Patch["deleted_at"] == nil || dueOf(t, w[1]) != today {
		t.Fatalf("clear: %+v %v", w, err)
	}

	// Never a day after today.
	if _, err := PlanLog(series, row, all, "2026-10-15", LogDone, "", 500, today); err == nil {
		t.Fatal("a future day was logged")
	}
}

// TestGapActOn (habit-gap D3): completing the series, as any writer does, records
// today and moves the series on from today, early or late.
func TestGapActOn(t *testing.T) {
	for _, tc := range []struct{ due, today, next string }{
		{"2026-10-10", "2026-10-14", "2026-10-16"}, // late
		{"2026-10-16", "2026-10-14", "2026-10-16"}, // early
	} {
		all := rows("every 2 days after completion", tc.due, map[string]string{"2026-10-08": "done"}, nil)
		plan, err := opsync.PlanActOn(series, all[0], "", opsync.OccurrenceAction{Kind: "complete"}, all, 500, tc.today)
		if err != nil || plan.RecordID != opsync.OccurrenceID(series, tc.today) || plan.Series == nil {
			t.Fatalf("%s: %+v %v", tc.due, plan, err)
		}
		if got := dueOf(t, Write{Patch: plan.Series}); got != tc.next {
			t.Fatalf("%s: next %s, want %s", tc.due, got, tc.next)
		}
	}
	// A task that is not a habit keeps completing its current occurrence.
	all := rows("every 2 days after completion", "2026-10-10", nil, nil)
	plain := opsync.Entity{}
	for k, v := range all[0] {
		plain[k] = v
	}
	plain["habit"] = json.RawMessage("false")
	plan, err := opsync.PlanActOn(series, plain, "", opsync.OccurrenceAction{Kind: "complete"}, []opsync.Entity{plain}, 500, "2026-10-14")
	if err != nil || plan.RecordID != opsync.OccurrenceID(series, "2026-10-10") {
		t.Fatalf("plain: %+v %v", plan, err)
	}
}
