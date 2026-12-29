package inbox

// Subtasks follow their parent out of Anytime (OpenSpec changes
// anytime-follows-parent, anytime-follows-dated-parent): the rule of
// web/src/lib/heldBack.ts, ported so the assistant tools and `ot` list what
// the app lists. Both read web/src/lib/heldBack.vectors.json.

// Above is what the rule reads of a task above a subtask.
type Above struct {
	Planned
	ParentID string
	// Blocked: the task waits for an open task.
	Blocked bool
}

// HoldsBack reports a task out of Anytime by its own plan (a do-on date,
// deadline, start or time sector) or blocked: its subtasks follow it out.
func HoldsBack(a Above) bool {
	return a.HasDue || a.HasDeadline || a.Start != "" || a.Sector != "" || a.Blocked
}

// HeldBack reports a task whose parent, or an open task higher up, is planned
// or blocked. lookup reads a task by id; parentID is the task's own parent.
func HeldBack(parentID string, lookup func(id string) (Above, bool)) bool {
	seen := map[string]bool{}
	for id := parentID; id != "" && !seen[id]; {
		seen[id] = true
		a, ok := lookup(id)
		if !ok {
			return false
		}
		if !a.Completed && !a.Deleted && HoldsBack(a) {
			return true
		}
		id = a.ParentID
	}
	return false
}
