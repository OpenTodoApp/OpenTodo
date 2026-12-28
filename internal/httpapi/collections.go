package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"net/http"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/iconset"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// REST collections: every write goes through the op log (ApplyStrict), like a
// device would, so REST and sync writes converge the same way.

var serverDevice = opsync.ServerDevice

// peopleData are the collections about the people a user keeps.
var peopleData = map[string]bool{"person": true, "moment": true}

// collection is the entity a collection route names, or false with the refusal
// answered. People are other people's data (OpenSpec change people, D4): a read
// or agent token, which AI tools hold, does not reach them.
func collection(w http.ResponseWriter, r *http.Request) (string, bool) {
	e, ok := opsync.Plural[r.PathValue("collection")]
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "unknown collection")
		return "", false
	}
	if peopleData[e] && !auth.FullAccess(tokenFrom(r.Context()).Scope) && sessionFrom(r.Context()) == nil {
		writeError(w, http.StatusForbidden, "insufficient_scope", "people need a signed-in session or a full-access API token")
		return "", false
	}
	return e, true
}

func (s *Server) handleList(w http.ResponseWriter, r *http.Request) {
	entity, ok := collection(w, r)
	if !ok {
		return
	}
	if entity == "task" && r.URL.Query().Has("workspace_id") {
		if r, ok = s.taskWorkspace(w, r); !ok {
			return
		}
	}
	after, before, msg := completionRange(r, entity)
	if msg != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", msg)
		return
	}
	// project_id lists one project's items (performance-10k): the database
	// reads that project's rows, not the whole account's.
	var match *opsync.Match
	if q := r.URL.Query(); q.Has("project_id") {
		_, has := opsync.Schema[entity]["project_id"]
		if !has || q.Get("project_id") == "" {
			writeError(w, http.StatusBadRequest, "invalid_input", "project_id: give a project id, on a collection whose items have a project")
			return
		}
		match = &opsync.Match{Field: "project_id", Value: json.RawMessage(opsync.QuoteJSON(q.Get("project_id")))}
	}
	list, err := s.sync.ListWhere(r.Context(), userFrom(r.Context()).ID, entity, r.URL.Query().Get("include_deleted") == "true", match)
	if err != nil {
		s.internal(w, err)
		return
	}
	if list, msg = filterObjectives(r, entity, list); msg != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", msg)
		return
	}
	if after != 0 || before != 0 {
		kept := list[:0]
		for _, e := range list {
			var at float64
			if raw, ok := e["completed_at"]; ok {
				_ = json.Unmarshal(raw, &at)
			}
			// A habit's skipped occurrence record is not a completion (habits D6).
			if string(e["skipped"]) == "true" {
				continue
			}
			if agenttools.InCompletionRange(int64(at), after, before) {
				kept = append(kept, e)
			}
		}
		list = kept
	}
	if err := s.annotateProjects(r.Context(), entity, list...); err != nil {
		s.internal(w, err)
		return
	}
	result := map[string]any{r.PathValue("collection"): list}
	if entity == "task" && r.URL.Query().Get("include_state") == "true" {
		filtered := match != nil || after != 0 || before != 0
		if err := s.addTaskState(r.Context(), result, list, filtered); err != nil {
			s.internal(w, err)
			return
		}
	}
	writeJSON(w, http.StatusOK, result)
}

func (s *Server) handleGet(w http.ResponseWriter, r *http.Request) {
	entity, ok := collection(w, r)
	if !ok {
		return
	}
	e, err := s.sync.Get(r.Context(), userFrom(r.Context()).ID, entity, r.PathValue("id"))
	if err != nil {
		s.internal(w, err)
		return
	}
	if e == nil || e.Deleted() {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	if err := s.annotateProjects(r.Context(), entity, e); err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, e)
}

func (s *Server) handleCreate(w http.ResponseWriter, r *http.Request) {
	entity, ok := collection(w, r)
	if !ok {
		return
	}
	withDefault, ok := defaultReminderFlag(w, r, entity)
	if !ok {
		return
	}
	var body map[string]json.RawMessage
	if err := readJSON(r, &body); err != nil {
		badBody(w, err)
		return
	}
	reusing, ok := takeReuse(w, entity, body)
	if !ok {
		return
	}
	key, keyed, handled := idempotencyKey(w, r)
	if handled {
		return
	}
	uid := userFrom(r.Context()).ID
	now := s.now().UnixMilli()
	id := ids.New()
	if keyed {
		id = s.idemEntityID(uid, r.PathValue("collection"), key)
	}
	if _, has := body["created_at"]; !has {
		body["created_at"] = json.RawMessage(fmt.Sprint(now))
	}
	if entity == "task" {
		if _, has := body["priority"]; !has {
			body["priority"] = json.RawMessage("4")
		}
	}
	applyCreateDefaults(entity, body, now, keyed, id)
	reachDefaults(r.Context(), entity, body)
	delete(body, "id")
	stripAnnotations(entity, body)
	if entity == "view" {
		if err := s.checkView(r.Context(), userFrom(r.Context()).ID, id, body, nil); err != nil {
			s.viewError(w, err)
			return
		}
	}
	if entity == "rule" {
		applyRuleDefaults(body)
		if err := s.checkRule(r.Context(), uid, body, nil); err != nil {
			s.ruleError(w, err)
			return
		}
	}
	if !valuesOK(w, entity, body) || (entity == "person" && !personNamed(w, body)) || !createdByOK(w, entity, uid, body, nil) || (entity == "objective" && !s.objectiveWriteOK(r.Context(), w, uid, id, body, nil)) || (entity == "goal" && !goalWriteOK(w, body, nil)) || !s.deskOK(r.Context(), w, uid, entity, body) {
		return
	}
	if entity == "task" {
		if !s.rotationOK(r.Context(), w, body, nil) {
			return
		}
		canonicalizeRecurrence(body, nil)
		pairDayPart(body)
		// Custom field values become fields.<id> keys before an idempotent
		// replay compares the planned ops (custom-fields D3).
		if msg, err := s.checkTaskFields(r.Context(), uid, body, nil); err != nil {
			s.internal(w, err)
			return
		} else if msg != "" {
			writeError(w, http.StatusBadRequest, "invalid_input", msg)
			return
		}
	}
	if entity == "field" {
		if msg, err := s.checkField(r.Context(), uid, id, body, nil); err != nil {
			s.internal(w, err)
			return
		} else if msg != "" {
			writeError(w, http.StatusBadRequest, "invalid_input", msg)
			return
		}
	}
	if entity == "reminder" {
		if msg, err := s.completeReminderBody(r.Context(), userFrom(r.Context()).ID, body, nil); err != nil {
			s.internal(w, err)
			return
		} else if msg != "" {
			writeError(w, http.StatusBadRequest, "invalid_input", msg)
			return
		}
	}
	if keyed {
		state, err := s.replayState(r.Context(), uid, entity, id, body, func(f string) string { return idemOpID(id, f) })
		if err != nil {
			s.internal(w, err)
			return
		}
		switch state {
		case replayMatch:
			s.writeReplay(w, r, entity, id)
			return
		case replayConflict:
			writeIdempotencyConflict(w, "")
			return
		}
	}
	// After the replay: who was there may have been deleted since the first try.
	if entity == "moment" && !s.momentOK(w, r, body, nil) {
		return
	}
	if msg, err := s.checkReferences(r.Context(), userFrom(r.Context()).ID, entity, body); err != nil {
		s.internal(w, err)
		return
	} else if msg != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", msg)
		return
	}
	if msg, err := s.checkSections(r.Context(), userFrom(r.Context()).ID, entity, body, nil); err != nil {
		s.internal(w, err)
		return
	} else if msg != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", msg)
		return
	}
	if err := s.validateParent(r.Context(), entity, id, body, nil); err != nil {
		s.parentError(w, err)
		return
	}
	if reusing {
		if r, ok = s.reuseCreate(w, r, body); ok {
			return
		}
	}
	ts := s.opTS()
	extra, err := s.createDefaultReminder(r.Context(), uid, id, body, ts, withDefault, keyed)
	if err != nil {
		s.internal(w, err)
		return
	}
	if keyed {
		ops := make([]opsync.Op, 0, len(body))
		for field, value := range body {
			ops = append(ops, opsync.Op{ID: idemOpID(id, field), Entity: entity, EntityID: id, Field: field, Value: value, TS: ts, Device: serverDevice})
		}
		s.writeOps(w, r, entity, id, append(ops, extra...), http.StatusCreated, body)
		return
	}
	s.writeFieldsAt(w, r, entity, id, body, http.StatusCreated, extra, ts)
}

// applyCreateDefaults fills a new label's name and colour and a new view's
// defaults when the body leaves them out.
func applyCreateDefaults(entity string, body map[string]json.RawMessage, now int64, keyed bool, id string) {
	if entity == "view" {
		applyViewDefaults(body)
	}
	if _, has := body["position"]; !has && entity != "reminder" && entity != "moment" {
		body["position"] = json.RawMessage(fmt.Sprint(now))
	}
	if _, has := body["kind"]; entity == "moment" && !has {
		body["kind"], _ = json.Marshal(persons.MomentKinds[0])
	}
	if entity != "label" {
		return
	}
	if _, has := body["name"]; !has {
		body["name"] = json.RawMessage(`""`)
	}
	if _, has := body["color"]; !has {
		pick := int(now)
		if keyed {
			// A retried keyed create must plan the same colour.
			pick = int(id[0])
		}
		body["color"] = json.RawMessage(opsync.QuoteJSON(labelPalette[pick%len(labelPalette)]))
	}
}

// labelPalette gives API-created labels a colour when the caller sets none.
var labelPalette = []string{"#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"}

// checkReferences enforces the REST-only rules that the sync path cannot: a label
// needs a non-empty name, and a task may only reference existing, non-deleted labels.
// It returns a user-facing message when the body is rejected. Type errors are left
// to the schema validation in Apply so the two never disagree.
func (s *Server) checkReferences(ctx context.Context, uid, entity string, body map[string]json.RawMessage) (string, error) {
	if entity == "note" {
		return s.checkNoteBody(ctx, uid, body)
	}
	if entity == "label" {
		if raw, has := body["name"]; has {
			var name string
			if err := json.Unmarshal(raw, &name); err == nil && strings.TrimSpace(name) == "" {
				return "label.name must not be empty", nil
			}
		}
		if raw, has := body["icon"]; has && string(raw) != "null" {
			var name string
			if json.Unmarshal(raw, &name) != nil || !iconset.Valid(name) {
				return fmt.Sprintf("label.icon must be a name from the icon catalogue or null, got %s", raw), nil
			}
		}
	}
	if entity == "task" {
		if raw, has := body["labels"]; has {
			var ids []string
			if err := json.Unmarshal(raw, &ids); err != nil {
				return "", nil
			}
			for _, id := range ids {
				l, err := s.sync.Get(ctx, uid, "label", id)
				if err != nil {
					return "", err
				}
				if l == nil || l.Deleted() {
					return fmt.Sprintf("task.labels references unknown or deleted label %q", id), nil
				}
			}
		}
	}
	return "", nil
}

// errInvalidParent marks a parent_id rejected by validateTaskParent or validateProjectParent.
var errInvalidParent = errors.New("invalid parent")

// validateParent dispatches the tree rules of the entity being written.
func (s *Server) validateParent(ctx context.Context, entity, id string, body map[string]json.RawMessage, existing opsync.Entity) error {
	uid := userFrom(ctx).ID
	switch entity {
	case "task":
		return s.validateTaskParent(ctx, uid, id, body, existing)
	case "project":
		return s.validateProjectParent(ctx, uid, id, body)
	}
	return nil
}

func (s *Server) parentError(w http.ResponseWriter, err error) {
	if errors.Is(err, errInvalidParent) {
		writeError(w, http.StatusBadRequest, "invalid_input", strings.TrimPrefix(err.Error(), errInvalidParent.Error()+": "))
		return
	}
	s.internal(w, err)
}

// validateTaskParent enforces the subtask tree rules on REST writes (OpenSpec
// `subtasks`): a parent must exist and not be deleted, share the task's project,
// and must not be the task itself or one of its descendants. REST requests are
// handled sequentially against current state, so rejecting is safe here; sync
// ops are never rejected for tree reasons, clients break cycles by display.
func (s *Server) validateTaskParent(ctx context.Context, uid, id string, body map[string]json.RawMessage, existing opsync.Entity) error {
	raw, has := body["parent_id"]
	if !has || string(raw) == "null" {
		return nil
	}
	var parentID string
	if err := json.Unmarshal(raw, &parentID); err != nil || parentID == "" {
		return fmt.Errorf("%w: task.parent_id must be null or a task id", errInvalidParent)
	}
	if parentID == id {
		return fmt.Errorf("%w: task.parent_id: a task cannot be its own parent", errInvalidParent)
	}
	parent, err := s.sync.Get(ctx, uid, "task", parentID)
	if err != nil {
		return err
	}
	if parent == nil || parent.Deleted() {
		return fmt.Errorf("%w: task.parent_id: parent task not found", errInvalidParent)
	}
	project := idOf(body["project_id"])
	if _, has := body["project_id"]; !has && existing != nil {
		project = idOf(existing["project_id"])
	}
	if idOf(parent["project_id"]) != project {
		return fmt.Errorf("%w: task.parent_id: parent must be in the same project", errInvalidParent)
	}
	cycle, err := s.chainReaches(ctx, uid, "task", parentID, parent, id)
	if err != nil {
		return err
	}
	if cycle {
		return fmt.Errorf("%w: task.parent_id: parent is a descendant of the task", errInvalidParent)
	}
	return nil
}

// validateProjectParent enforces the project tree rules on REST writes (OpenSpec
// `project-hierarchy`): a parent must exist and not be deleted, and must not be
// the project itself or one of its descendants. Same reasoning as for tasks: REST
// is sequential against current state, sync ops are never rejected for tree reasons.
func (s *Server) validateProjectParent(ctx context.Context, uid, id string, body map[string]json.RawMessage) error {
	raw, has := body["parent_id"]
	if !has || string(raw) == "null" {
		return nil
	}
	var parentID string
	if err := json.Unmarshal(raw, &parentID); err != nil || parentID == "" {
		return fmt.Errorf("%w: project.parent_id must be null or a project id", errInvalidParent)
	}
	if parentID == id {
		return fmt.Errorf("%w: project.parent_id: a project cannot be its own parent", errInvalidParent)
	}
	parent, err := s.sync.Get(ctx, uid, "project", parentID)
	if err != nil {
		return err
	}
	if parent == nil || parent.Deleted() {
		return fmt.Errorf("%w: project.parent_id: parent project not found", errInvalidParent)
	}
	cycle, err := s.chainReaches(ctx, uid, "project", parentID, parent, id)
	if err != nil {
		return err
	}
	if cycle {
		return fmt.Errorf("%w: project.parent_id: parent is a descendant of the project", errInvalidParent)
	}
	return nil
}

// chainReaches walks parent pointers upwards from `start` in the materialized
// fields and reports whether `target` is on the chain, which would close a cycle.
// The visited set guards against a cycle that already exists in synced data, so
// the walk is bounded by the number of entities.
func (s *Server) chainReaches(ctx context.Context, uid, entity, startID string, start opsync.Entity, target string) (bool, error) {
	seen := map[string]bool{startID: true}
	for cur := start; cur != nil; {
		next := idOf(cur["parent_id"])
		if next == "" {
			return false, nil
		}
		if next == target {
			return true, nil
		}
		if seen[next] {
			return false, nil
		}
		seen[next] = true
		var err error
		if cur, err = s.sync.Get(ctx, uid, entity, next); err != nil {
			return false, err
		}
	}
	return false, nil
}

func (s *Server) handlePatch(w http.ResponseWriter, r *http.Request) {
	entity, ok := collection(w, r)
	if !ok {
		return
	}
	withDefault, ok := defaultReminderFlag(w, r, entity)
	if !ok {
		return
	}
	var body map[string]json.RawMessage
	if err := readJSON(r, &body); err != nil {
		badBody(w, err)
		return
	}
	delete(body, "id")
	stripAnnotations(entity, body)
	if len(body) == 0 {
		writeError(w, http.StatusBadRequest, "bad_request", "no fields to update")
		return
	}
	existing, err := s.sync.Get(r.Context(), userFrom(r.Context()).ID, entity, r.PathValue("id"))
	if err != nil {
		s.internal(w, err)
		return
	}
	if existing == nil {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	if !valuesOK(w, entity, body) || !createdByOK(w, entity, userFrom(r.Context()).ID, body, existing) || (entity == "task" && !s.rotationOK(r.Context(), w, body, existing)) || !s.deskOK(r.Context(), w, userFrom(r.Context()).ID, entity, body) {
		return
	}
	if entity == "objective" && !s.objectiveWriteOK(r.Context(), w, userFrom(r.Context()).ID, r.PathValue("id"), body, existing) {
		return
	}
	if entity == "goal" && !goalWriteOK(w, body, existing) {
		return
	}
	if msg, err := s.checkReferences(r.Context(), userFrom(r.Context()).ID, entity, body); err != nil {
		s.internal(w, err)
		return
	} else if msg != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", msg)
		return
	}
	if msg, err := s.checkSections(r.Context(), userFrom(r.Context()).ID, entity, body, existing); err != nil {
		s.internal(w, err)
		return
	} else if msg != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", msg)
		return
	}
	// Custom fields (custom-fields D3): task values against the definitions of
	// the task's project after the write; definitions keep project and type.
	var fieldMsg string
	switch entity {
	case "task":
		fieldMsg, err = s.checkTaskFields(r.Context(), userFrom(r.Context()).ID, body, existing)
	case "field":
		fieldMsg, err = s.checkField(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"), body, existing)
	}
	if err != nil {
		s.internal(w, err)
		return
	} else if fieldMsg != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", fieldMsg)
		return
	}
	if len(body) == 0 {
		writeError(w, http.StatusBadRequest, "bad_request", "no fields to update")
		return
	}
	if err := s.validateParent(r.Context(), entity, r.PathValue("id"), body, existing); err != nil {
		s.parentError(w, err)
		return
	}
	var keepErr error
	switch entity {
	case "task":
		keepErr = s.keepTaskWorkspace(r.Context(), userFrom(r.Context()).ID, body, existing)
	case "project":
		keepErr = s.keepProjectWorkspace(r.Context(), userFrom(r.Context()).ID, body, existing)
	}
	if keepErr != nil {
		s.internal(w, keepErr)
		return
	}
	if entity == "view" {
		if err := s.checkView(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"), body, existing); err != nil {
			s.viewError(w, err)
			return
		}
	}
	if entity == "rule" {
		if err := s.checkRule(r.Context(), userFrom(r.Context()).ID, body, existing); err != nil {
			s.ruleError(w, err)
			return
		}
	}
	var extra []opsync.Op
	ts := s.opTS()
	if entity == "reminder" {
		if msg, err := s.completeReminderBody(r.Context(), userFrom(r.Context()).ID, body, existing); err != nil {
			s.internal(w, err)
			return
		} else if msg != "" {
			writeError(w, http.StatusBadRequest, "invalid_input", msg)
			return
		}
	}
	if entity == "task" {
		canonicalizeRecurrence(body, existing)
		pairDayPart(body)
		// Completing a recurring task records the occurrence and moves the series.
		recordID, record, ok, err := s.recurringCompletion(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"), body, existing, s.seriesToday(r.Context(), userFrom(r.Context()).ID))
		if err != nil {
			s.internal(w, err)
			return
		}
		if ok {
			extra = fieldOps("task", recordID, record, ts)
			// A recurring checklist starts again (recurring-checklists D1).
			reopen, err := s.sync.SubtasksToReopen(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"), existing)
			if err != nil {
				s.internal(w, err)
				return
			}
			for _, kid := range reopen {
				extra = append(extra, fieldOps("task", kid, map[string]json.RawMessage{"completed_at": json.RawMessage("null")}, ts)...)
			}
		}
		rops, err := s.patchReminderOps(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"), existing, body, ts, withDefault)
		if err != nil {
			s.internal(w, err)
			return
		}
		extra = append(extra, rops...)
	}
	if entity == "moment" && !s.momentOK(w, r, body, existing) {
		return
	}
	s.writeFieldsAt(w, withIfMatch(r, entity, body), entity, r.PathValue("id"), body, http.StatusOK, extra, ts)
}

func (s *Server) handleDelete(w http.ResponseWriter, r *http.Request) {
	entity, ok := collection(w, r)
	if !ok {
		return
	}
	existing, err := s.sync.Get(r.Context(), userFrom(r.Context()).ID, entity, r.PathValue("id"))
	if err != nil {
		s.internal(w, err)
		return
	}
	if existing == nil || existing.Deleted() {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	body := map[string]json.RawMessage{"deleted_at": json.RawMessage(fmt.Sprint(s.now().UnixMilli()))}
	ts := s.opTS()
	var extra []opsync.Op
	if entity == "section" {
		// Its open tasks fall back to "No section" in the same batch (board-view).
		if extra, err = s.sectionDeleteOps(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"), ts); err != nil {
			s.internal(w, err)
			return
		}
	}
	s.writeFieldsAt(w, r, entity, r.PathValue("id"), body, http.StatusNoContent, extra, ts)
}

// fieldOps turns the fields of one entity into server-stamped ops.
func fieldOps(entity, id string, body map[string]json.RawMessage, ts int64) []opsync.Op {
	ops := make([]opsync.Op, 0, len(body))
	for field, value := range body {
		ops = append(ops, opsync.Op{ID: ids.New(), Entity: entity, EntityID: id, Field: field, Value: value, TS: ts, Device: serverDevice})
	}
	return ops
}

// writeFieldsAt turns a REST body into ops stamped with ts and applies them
// with extra ops (other entities) in the same batch; the response still
// describes entity/id.
func (s *Server) writeFieldsAt(w http.ResponseWriter, r *http.Request, entity, id string, body map[string]json.RawMessage, status int, extra []opsync.Op, ts int64) {
	s.writeOps(w, r, entity, id, append(fieldOps(entity, id, body, ts), extra...), status, nil)
}

// collectionRefusals explain a refused collection write.
var collectionRefusals = refusals{
	opsync.ReasonScopeChange: refuse(http.StatusBadRequest, "scope_change",
		"task.project_id: the target project is shared differently; create a copy there and delete this task instead"),
	opsync.ReasonCycle: func(w http.ResponseWriter, rej *opsync.RejectedError) {
		writeError(w, http.StatusBadRequest, "invalid_input",
			fmt.Sprintf("task.blocked_by: %q already waits for this task, so this would make it wait for itself", rej.Detail))
	},
	opsync.ReasonNotInScope: func(w http.ResponseWriter, rej *opsync.RejectedError) {
		writeError(w, http.StatusBadRequest, "invalid_input",
			fmt.Sprintf("task.blocked_by: %q is not in the same project sharing as this task (blockers must be shared the same way)", rej.Detail))
	},
	opsync.ReasonInvalidOccurrence: refuse(http.StatusBadRequest, "invalid_input",
		"task.occurrence_date: only an occurrence record (a task with series_id) has one, and it never changes once set"),
	opsync.ReasonInvalidSplit: refuse(http.StatusBadRequest, "invalid_input",
		"task.split_from: only a recurring task names the series it continues, in the same project sharing, and it never changes once set"),
	opsync.ReasonCreatedBySet: refuse(http.StatusBadRequest, "invalid_input",
		"task.created_by is set by the server when the task is created and never changes"),
	opsync.ReasonNotAMember: notAMember,
	otherRefusal: func(w http.ResponseWriter, rej *opsync.RejectedError) {
		writeError(w, http.StatusForbidden, "forbidden", "your role on this project does not allow changing "+rej.Op.Entity+"."+rej.Op.Field)
	},
}

// keyedRefusals are collectionRefusals for an Idempotency-Key create: the
// derived id is taken by an entity this user may not write.
var keyedRefusals = func() refusals {
	r := maps.Clone(collectionRefusals)
	r[opsync.ReasonForbidden] = func(w http.ResponseWriter, _ *opsync.RejectedError) { writeIdempotencyConflict(w, "") }
	return r
}()

// writeOps applies a REST write's ops and answers with entity/id. keyedBody is
// the planned body of an Idempotency-Key create (nil otherwise): a concurrent
// duplicate that applied nothing new answers as a replay or a conflict, and a
// refused keyed create as a conflict.
func (s *Server) writeOps(w http.ResponseWriter, r *http.Request, entity, id string, ops []opsync.Op, status int, keyedBody map[string]json.RawMessage) {
	uid := userFrom(r.Context()).ID
	keyed := keyedBody != nil
	// REST writes are all or nothing: one refused field refuses the request.
	reasons := collectionRefusals
	if keyed {
		reasons = keyedRefusals
	}
	res, ok := s.applyREST(w, r.Context(), uid, ops, "", reasons)
	if !ok {
		return
	}
	if res.Applied == 0 && keyed {
		// A concurrent request with the same key applied first.
		state, err := s.replayState(r.Context(), uid, entity, id, keyedBody, func(f string) string { return idemOpID(id, f) })
		if err != nil {
			s.internal(w, err)
			return
		}
		if state != replayMatch {
			writeIdempotencyConflict(w, "")
			return
		}
		s.writeReplay(w, r, entity, id)
		return
	}
	if status == http.StatusNoContent {
		w.WriteHeader(status)
		return
	}
	e, err := s.sync.Get(r.Context(), uid, entity, id)
	if err != nil {
		s.internal(w, err)
		return
	}
	if err := s.annotateProjects(r.Context(), entity, e); err != nil {
		s.internal(w, err)
		return
	}
	presentReused(r, e)
	writeJSON(w, status, e)
}

// reachDefaults places a new item of a token limited to workspaces in the
// token's first workspace when the body names no workspace and no project or
// task to follow (token-workspaces D3), never the account's default workspace.
func reachDefaults(ctx context.Context, entity string, body map[string]json.RawMessage) {
	ws := opsync.ReachWorkspaces(ctx)
	if len(ws) == 0 {
		return
	}
	switch entity {
	case "task", "project", "label", "view", "note", "rule":
	default:
		return
	}
	if v, has := body["workspace_id"]; has && string(v) != "null" {
		return
	}
	for _, f := range []string{"project_id", "parent_id"} {
		if v, has := body[f]; has && string(v) != "null" && string(v) != `""` {
			return
		}
	}
	body["workspace_id"] = json.RawMessage(opsync.QuoteJSON(ws[0]))
}
