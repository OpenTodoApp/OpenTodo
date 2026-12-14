package push

import (
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Repeating reminders (OpenSpec change repeating-reminders): a time reminder
// with repeat_minutes fires again every that many minutes after its stored
// firing while its task is open. Nothing is stored; the firing time is derived
// like web/src/lib/repeatReminder.ts intervalFireAt, and a delivery or a
// dismissal at or after it answers it, as for missed occurrences.

// intervalRepeats reports whether a reminder of kind with an interval of every
// minutes repeats on task t: a valid interval, a time kind and an open task. An
// absolute reminder of a repeating task does not repeat: its instant stays when
// the series moves on, so it would never stop.
func intervalRepeats(t opsync.Entity, kind string, every int64) bool {
	if every < opsync.MinReminderRepeat || every > opsync.MaxReminderRepeat || opsync.IsLocationKind(kind) {
		return false
	}
	if t == nil || !opsync.IsNull(t["completed_at"]) || t.Deleted() {
		return false
	}
	if kind == "absolute" {
		if r := opsync.StringOf(t["recurrence"]); r != "" {
			return false
		}
	}
	return true
}

// IntervalFireAt is the latest interval firing of a repeating reminder (kind,
// every minutes, stored firing fireAt) on task t: fireAt plus a whole number,
// at least one, of intervals, not after nowMs; ok=false otherwise. The twin of
// web intervalFireAt.
func IntervalFireAt(t opsync.Entity, kind string, every, fireAt, nowMs int64) (int64, bool) {
	if !intervalRepeats(t, kind, every) || fireAt > nowMs {
		return 0, false
	}
	step := every * 60_000
	k := (nowMs - fireAt) / step
	if k < 1 {
		return 0, false
	}
	return fireAt + k*step, true
}

// nextIntervalAt is the first interval firing of a repeating reminder after
// nowMs whose stored firing has passed; ok=false otherwise (dueQuery owns a
// stored firing still ahead). The twin of web nextIntervalFireAt.
func nextIntervalAt(t opsync.Entity, kind string, every, fireAt, nowMs int64) (int64, bool) {
	if !intervalRepeats(t, kind, every) || fireAt > nowMs {
		return 0, false
	}
	step := every * 60_000
	return fireAt + ((nowMs-fireAt)/step+1)*step, true
}
