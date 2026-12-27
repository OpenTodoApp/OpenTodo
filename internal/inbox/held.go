package inbox

import "github.com/OpenTodoApp/opentodo/internal/sector"

// Subtasks follow their parent in Anytime (OpenSpec change
// anytime-follows-parent): the rule of web/src/lib/heldBack.ts, ported so the
// assistant tools and `ot` list what the app lists. Both read
// web/src/lib/heldBack.vectors.json.

// Above is what the rule reads of a task above a subtask.
type Above struct {
	Planned
	ParentID string
	// Blocked: the task waits for an open task.
	Blocked bool
}

// SectorAhead reports a time sector whose period begins after today.
func SectorAhead(s, today string) bool {
	p, ok := sector.Parse(s)
	if !ok {
		return false
	}
	start, _ := p.Range()
	return start.Format("2006-01-02") > today
}

// Unavailable reports a task that cannot be done now: parked in Someday,
// starting after today, in a time sector still ahead, or blocked.
func Unavailable(a Above, today string) bool {
	return a.Start == "someday" || (a.Start != "" && a.Start > today) || SectorAhead(a.Sector, today) || a.Blocked
}

// HeldBack reports a task whose parent, or an open task higher up, is not
// available now. lookup reads a task by id; parentID is the task's own parent.
func HeldBack(parentID, today string, lookup func(id string) (Above, bool)) bool {
	seen := map[string]bool{}
	for id := parentID; id != "" && !seen[id]; {
		seen[id] = true
		a, ok := lookup(id)
		if !ok {
			return false
		}
		if !a.Completed && !a.Deleted && Unavailable(a, today) {
			return true
		}
		id = a.ParentID
	}
	return false
}
