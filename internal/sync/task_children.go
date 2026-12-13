package sync

import (
	"database/sql"
	"errors"
)

// The authored children of a task (comments, attachments, time entries) are
// placed the same way: a stored one in the home scope of its id, a new one in
// its task's scope.

// childState is what the resolver learned about one child id.
type childState struct {
	found        bool   // stored before this batch
	scope        string // the stored child's scope ("" when invisible to the submitter)
	task, author string // its task_id and its author field (author_id, or user_id)
}

// childHome looks a child up in every scope, once per batch (entity-id-ownership).
func (r *resolver) childHome(cache map[string]*childState, kind, authorField, id string) (*childState, error) {
	if st, ok := cache[id]; ok {
		return st, nil
	}
	st := &childState{}
	var err error
	if st.found, st.scope, st.task, st.author, err = r.pairHome(kind, id, "task_id", authorField); err != nil {
		return nil, err
	}
	cache[id] = st
	return st, nil
}

// newChildScope is the scope of a new child of taskID: the task's, stored or
// created in this batch, when the submitter can see it. A purged task takes its
// late children with it (reasonDiscard); one that never existed, or that the
// submitter cannot see, is ReasonForbidden.
func (r *resolver) newChildScope(taskID string) (scope, reason string, err error) {
	scope, found, err := r.existingTaskScope(taskID)
	if err != nil {
		return "", "", err
	}
	if !found {
		if !r.batchTasks[taskID] {
			var one int
			err := r.tx.QueryRowContext(r.ctx, `SELECT 1 FROM purges WHERE entity = 'task' AND entity_id = ? LIMIT 1`, taskID).Scan(&one)
			if err == nil {
				return "", reasonDiscard, nil
			}
			if !errors.Is(err, sql.ErrNoRows) {
				return "", "", err
			}
			return "", ReasonForbidden, nil
		}
		if scope, err = r.scopeOfChild("task", taskID); err != nil {
			return "", "", err
		}
	}
	if scope == "" || !r.acc.canSee(scope) {
		return "", ReasonForbidden, nil
	}
	return scope, "", nil
}

// newNoteChildScope is the scope of a new child of a standalone note: the
// note's, stored or created in this batch, when the submitter can see it
// (viewers included), as for a note's attachments (note-attachments D2).
func (r *resolver) newNoteChildScope(noteID string) (scope, reason string, err error) {
	if scope, err = r.scopeOfChild("note", noteID); err != nil {
		return "", "", err
	}
	if scope == "" || !r.acc.canSee(scope) {
		return "", ReasonForbidden, nil
	}
	if _, found, err := r.existingChildScope("note", noteID); err != nil {
		return "", "", err
	} else if !found && !r.batchNotes[noteID] {
		return "", ReasonForbidden, nil
	}
	return scope, "", nil
}
