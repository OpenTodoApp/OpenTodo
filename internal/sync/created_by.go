package sync

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// knownTasks is the ids of the tasks whose created_at the batch writes that the
// server already holds in some scope: for those the write is an edit, not a
// creation (StampCreatedBy).
func (s *Service) knownTasks(ctx context.Context, ops []Op) (map[string]bool, error) {
	var idList []any
	seen := map[string]bool{}
	for _, op := range ops {
		if op.Entity == "task" && op.Field == "created_at" && !seen[op.EntityID] {
			seen[op.EntityID] = true
			idList = append(idList, op.EntityID)
		}
	}
	known := map[string]bool{}
	for len(idList) > 0 {
		n := min(len(idList), 500)
		rows, err := s.db.QueryContext(ctx, `SELECT DISTINCT entity_id FROM scope_fields WHERE entity = 'task' AND entity_id IN (?`+
			strings.Repeat(",?", n-1)+`) AND field = 'created_at'`, idList[:n]...)
		if err != nil {
			return nil, err
		}
		for rows.Next() {
			var id string
			if err := rows.Scan(&id); err != nil {
				rows.Close()
				return nil, err
			}
			known[id] = true
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return nil, err
		}
		idList = idList[n:]
	}
	return known, nil
}

// StampCreatedBy records who created a task (OpenSpec change task-created-by,
// design D2) for server-side writes: a task created_at op for a task not in
// known, without a created_by op for the same task in the batch, gains one set
// to userID, with the same timestamp and device. known holds the tasks the
// server already has, whose created_at the batch merely rewrites (a CalDAV
// update, a REST PATCH). The added op's id derives from the created_at op's,
// so a retried batch stays a duplicate. A batch that names created_by itself (an
// occurrence record or a split piece copying its series' value, null included)
// keeps it. Devices write the field themselves: Apply (the sync path) does not
// stamp (design D3).
func StampCreatedBy(userID string, ops []Op, known map[string]bool) []Op {
	has := map[string]bool{}
	for _, op := range ops {
		if op.Entity == "task" && op.Field == "created_by" {
			has[op.EntityID] = true
		}
	}
	value := json.RawMessage("null")
	if userID != "" {
		value = JSONOf(userID)
	}
	var extra []Op
	for _, op := range ops {
		if op.Entity != "task" || op.Field != "created_at" || has[op.EntityID] || known[op.EntityID] {
			continue
		}
		has[op.EntityID] = true
		extra = append(extra, Op{ID: ids.NameID("created_by", op.ID), Entity: "task", EntityID: op.EntityID,
			Field: "created_by", Value: value, TS: op.TS, Device: op.Device})
	}
	if len(extra) == 0 {
		return ops
	}
	return append(append(make([]Op, 0, len(ops)+len(extra)), ops...), extra...)
}

// noteCreation remembers the tasks whose created_at this batch writes, so a
// created_by may arrive in the batch that creates (or copies) the task.
func (r *resolver) noteCreation(op Op) {
	if op.Entity == "task" && op.Field == "created_at" {
		if r.batchCreated == nil {
			r.batchCreated = map[string]bool{}
		}
		r.batchCreated[op.EntityID] = true
	}
}

// checkCreatedBy keeps task.created_by as written at creation (OpenSpec change
// task-created-by, design D4): an op that would change a stored value is
// refused, and so is a value for a task the scope already holds without one,
// unless the batch also writes the task's created_at (a creation, or a copy
// into another sharing scope). Writing the stored value again is accepted.
func (r *resolver) checkCreatedBy(op Op, scope string) (string, error) {
	stored, err := r.storedTaskField(scope, op.EntityID, "created_by")
	if err != nil {
		return "", err
	}
	if !IsNull(stored) {
		if !SameJSON(stored, op.Value) {
			return ReasonCreatedBySet, nil
		}
		return "", nil
	}
	if IsNull(op.Value) || r.batchCreated[op.EntityID] {
		return "", nil
	}
	created, err := r.storedTaskField(scope, op.EntityID, "created_at")
	if err != nil {
		return "", err
	}
	if created != nil {
		return ReasonCreatedBySet, nil
	}
	return "", nil
}
