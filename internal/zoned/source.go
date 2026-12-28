package zoned

import (
	"encoding/json"
	"time"
)

// The date an offset reminder counts from (OpenSpec change
// subtask-reminders-follow-parent): a relative reminder counts from its task's
// due date, a deadline reminder from its deadline, and a subtask without that
// date of its own from the nearest task above with one. The Go twin of
// web/src/lib/reminderSource.ts; both run web/src/lib/reminderSource.vectors.json.

// Dated is what the rule reads of a task: its parent and its two dates as stored.
type Dated struct {
	ParentID string
	Due      json.RawMessage
	Deadline json.RawMessage
}

// HasOwnDate reports whether the task has the date a reminder of kind counts from.
func HasOwnDate(t Dated, kind string) bool {
	if kind == "deadline" {
		var s string
		return json.Unmarshal(t.Deadline, &s) == nil && s != ""
	}
	return DecodeDue(t.Due) != nil
}

// ReminderSource walks up from id to the first task with the date of kind. It
// reports false when none has one, at an unknown id or a loop.
func ReminderSource(id, kind string, get func(id string) (Dated, bool)) (Dated, bool) {
	seen := map[string]bool{}
	for id != "" && !seen[id] {
		seen[id] = true
		t, ok := get(id)
		if !ok {
			break
		}
		if HasOwnDate(t, kind) {
			return t, true
		}
		id = t.ParentID
	}
	return Dated{}, false
}

// SourceFireAt is the firing instant of an offset reminder of kind counting
// from source, or JSON null when there is no source.
func SourceFireAt(kind string, source Dated, found bool, offset json.RawMessage, loc *time.Location) json.RawMessage {
	if !found {
		return json.RawMessage("null")
	}
	if kind == "deadline" {
		return DeadlineFireAt(source.Deadline, offset, loc)
	}
	return RelativeFireAt(DecodeDue(source.Due), offset, loc)
}
