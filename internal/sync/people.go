package sync

import "encoding/json"

// The people of a task (OpenSpec change multiple-assignees, design D1): its
// assignee and its co-assignees, each once, the assignee first. Every question
// "is this task assigned to X" asks this, never assignee_id alone, so a
// co-assignee counts everywhere. Pinned by web/src/lib/people.vectors.json,
// which the TypeScript twin reads too.

// MaxCoAssignees caps a task's co-assignees: with the assignee, at most twenty
// people, like a rotation (multiple-assignees D1).
const MaxCoAssignees = MaxRotation - 1

// TaskPeople lists the account ids a task is assigned to, the assignee first.
func TaskPeople(assignee json.RawMessage, co json.RawMessage) []string {
	var out []string
	seen := map[string]bool{}
	if a := StringOf(assignee); a != "" {
		out = append(out, a)
		seen[a] = true
	}
	for _, id := range idList(co) {
		if id != "" && !seen[id] {
			out = append(out, id)
			seen[id] = true
		}
	}
	return out
}

// RowPeople is TaskPeople of a task row.
func RowPeople(row Entity) []string { return TaskPeople(row["assignee_id"], row["co_assignees"]) }

// AssignedTo reports whether user is one of a task row's people.
func AssignedTo(row Entity, user string) bool {
	for _, id := range RowPeople(row) {
		if id == user {
			return true
		}
	}
	return false
}

// AssignedToOthersOnly reports whether a task row has people and user is not
// one of them: the personal views leave such a task out (personal-views-assignee).
func AssignedToOthersOnly(row Entity, user string) bool {
	people := RowPeople(row)
	if len(people) == 0 {
		return false
	}
	for _, id := range people {
		if id == user {
			return false
		}
	}
	return true
}
