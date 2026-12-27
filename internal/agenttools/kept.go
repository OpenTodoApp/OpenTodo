package agenttools

import (
	"github.com/OpenTodoApp/opentodo/internal/kept"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Kept subtasks in the agent tools (OpenSpec change keep-open-subtasks, design D5).

// isKept reports whether t is a kept subtask (internal/kept).
func (snap *snapshot) isKept(t opsync.Entity) bool {
	if snap.kept == nil {
		snap.kept = kept.OfRows(snap.tasks)
	}
	return snap.kept[t.String("id")]
}

// openDescendants are the open tasks below id at any depth, parents first.
func (snap *snapshot) openDescendants(id string) []opsync.Entity {
	kids := map[string][]opsync.Entity{}
	for _, t := range snap.tasks {
		if p := t.String("parent_id"); p != "" {
			kids[p] = append(kids[p], t)
		}
	}
	var out []opsync.Entity
	seen := map[string]bool{id: true}
	for level := []string{id}; len(level) > 0; {
		var next []string
		for _, p := range level {
			for _, k := range kids[p] {
				kid := k.String("id")
				if seen[kid] {
					continue
				}
				seen[kid] = true
				next = append(next, kid)
				if isOpen(k) {
					out = append(out, k)
				}
			}
		}
		level = next
	}
	return out
}

// listed reports whether t belongs in a list of open work or a count: visible
// (archived projects as asked) and not kept.
func (snap *snapshot) listed(t opsync.Entity, includeArchived bool) bool {
	return snap.visible(t, includeArchived) && !snap.isKept(t)
}

// parentsFinished lists the parents a completion batch finishes when the user
// completes a parent with its last subtask (user_prefs.complete_parent "auto",
// #3731), as the web app's planParentsCompleted: a live, open parent that
// neither repeats nor is a habit, every live subtask of which is completed or
// in completed (the tasks the batch completes); then its own parent the same
// way. In line order of completed, each parent once.
func (snap *snapshot) parentsFinished(completed []string) []opsync.Entity {
	byID := map[string]opsync.Entity{}
	kids := map[string][]opsync.Entity{}
	for _, t := range snap.tasks {
		if t.Number("deleted_at") != 0 {
			continue
		}
		byID[t.String("id")] = t
		if p := t.String("parent_id"); p != "" {
			kids[p] = append(kids[p], t)
		}
	}
	done := map[string]bool{}
	for _, id := range completed {
		done[id] = true
	}
	finished := func(t opsync.Entity) bool { return !isOpen(t) || done[t.String("id")] }
	var out []opsync.Entity
	for level := completed; len(level) > 0; {
		var next []string
		for _, id := range level {
			parent, ok := byID[byID[id].String("parent_id")]
			if !ok || finished(parent) || parent.String("recurrence") != "" || parent.Bool("habit") {
				continue
			}
			all := true
			for _, k := range kids[parent.String("id")] {
				if !finished(k) {
					all = false
					break
				}
			}
			if !all {
				continue
			}
			pid := parent.String("id")
			done[pid] = true
			out = append(out, parent)
			next = append(next, pid)
		}
		level = next
	}
	return out
}
