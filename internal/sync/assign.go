package sync

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/notify"
)

// Assignment events (OpenSpec change `task-assignment`, design D4).

// AddSink registers a notification sink. Every sink receives the assignment
// events of committed batches, in registration order. Call it during wiring,
// before the service handles requests. A service without sinks emits nothing.
func (s *Service) AddSink(sink notify.Sink) {
	if sink != nil {
		s.sinks = append(s.sinks, sink)
	}
}

// EmitPageActivity hands a task page event (a guest's reply or completion) to
// the sinks (OpenSpec task-pages, design D9).
func (s *Service) EmitPageActivity(ctx context.Context, e notify.PageEvent) {
	s.sinks.PageActivity(ctx, e)
}

// EmitMemberInvited hands a membership invitation to the sinks
// (member-add-consent D5).
func (s *Service) EmitMemberInvited(ctx context.Context, e notify.MemberInvited) {
	s.sinks.MemberInvited(ctx, e)
}

// emitAssignments hands one notify.Assigned event per task whose assignee_id
// changed in a committed batch to someone other than its author. It runs after
// commit, so the sinks see the stored state and cannot affect the batch.
func (s *Service) emitAssignments(ctx context.Context, author string, at int64, changes []Change) {
	if len(s.sinks) == 0 {
		return
	}
	// Series completed in this batch: a new occurrence record names them
	// (chore-rotation D5), so their assignee change is a turn passing.
	completed := map[string]bool{}
	for _, c := range changes {
		if fc, ok := c.Fields["series_id"]; ok && c.Entity == "task" {
			if id := StringOf(fc.To); id != "" {
				completed[id] = true
			}
		}
	}
	s.emitAssigned(ctx, at, changes, func(c Change) (string, bool) { return author, completed[c.EntityID] })
}

// EmitHandOffs hands the assignment events of a committed departure (a member
// who left, was removed or lost their group, a deleted account) to the sinks.
// A departure sets an assignee only when it passes a rotating task's turn, so
// every event is worded as a turn (rotation-handoff-notice D1). A change's
// author is the actor of the departure, who is not told.
func (s *Service) EmitHandOffs(ctx context.Context, changes []Change) {
	if len(s.sinks) == 0 || len(changes) == 0 {
		return
	}
	s.emitAssigned(ctx, s.now().UnixMilli(), changes, func(c Change) (string, bool) { return c.UserID, true })
}

// emitAssigned emits one event per task change that sets an assignee other
// than its author; who gives a change's author and whether it passes a turn.
func (s *Service) emitAssigned(ctx context.Context, at int64, changes []Change, who func(Change) (string, bool)) {
	names := map[string]string{}
	for _, c := range changes {
		if c.Entity != "task" {
			continue
		}
		// A new occurrence record copies its series' people: nobody was
		// assigned anything (the series' own change carries a turn).
		if _, record := c.Fields["series_id"]; record {
			continue
		}
		people := newlyAssigned(c)
		if len(people) == 0 {
			continue
		}
		author, turn := who(c)
		actorName, loaded := names[author]
		var title, pid, pname string
		for _, assignee := range people {
			if assignee == author {
				continue
			}
			if !loaded {
				actorName, loaded = s.userName(ctx, author), true
				names[author] = actorName
			}
			if title == "" {
				title = s.stringField(ctx, c.ScopeID, "task", c.EntityID, "title")
				pid, pname = s.taskProject(ctx, c.ScopeID, c.EntityID)
			}
			e := notify.Assigned{AssigneeID: assignee, ActorID: author, ActorName: actorName, TaskID: c.EntityID, At: at, Turn: turn,
				TaskTitle: title, ProjectID: pid, ProjectName: pname}
			s.sinks.Assigned(ctx, e)
		}
	}
}

// newlyAssigned lists the people a task change assigns: the new assignee, and
// each co-assignee that was not one before (multiple-assignees D1), each once.
// A co-assignee who becomes the assignee is not assigned anew.
func newlyAssigned(c Change) []string {
	var out []string
	before := map[string]bool{}
	if fc, ok := c.Fields["co_assignees"]; ok {
		for _, id := range idList(fc.From) {
			before[id] = true
		}
	}
	if fc, ok := c.Fields["assignee_id"]; ok {
		if from := StringOf(fc.From); from != "" {
			before[from] = true
		}
		if id := StringOf(fc.To); id != "" && !before[id] {
			out = append(out, id)
			before[id] = true
		}
	}
	if fc, ok := c.Fields["co_assignees"]; ok {
		for _, id := range idList(fc.To) {
			if !before[id] {
				out = append(out, id)
				before[id] = true
			}
		}
	}
	return out
}

// taskProject is the project of a task for notification text: its id and
// name, both "" for a task in the Inbox.
func (s *Service) taskProject(ctx context.Context, scope, taskID string) (id, name string) {
	id = StringOf(json.RawMessage(s.rawField(ctx, scope, "task", taskID, "project_id")))
	if id == "" {
		if pid, ok := strings.CutPrefix(scope, "project:"); ok {
			id = pid
		}
	}
	if id != "" {
		name = s.stringField(ctx, scope, "project", id, "name")
	}
	return id, name
}

func (s *Service) userName(ctx context.Context, id string) string {
	var name, email string
	if err := s.db.QueryRowContext(ctx, `SELECT COALESCE(name,''), COALESCE(email,'') FROM users WHERE id = ?`, id).Scan(&name, &email); err != nil {
		return ""
	}
	if name == "" {
		return email
	}
	return name
}

// rawField reads one materialized value ("" when absent or on error: events are
// best effort and never fail a batch that has already committed).
func (s *Service) rawField(ctx context.Context, scope, entity, id, field string) string {
	var v string
	err := s.db.QueryRowContext(ctx, `SELECT value FROM scope_fields WHERE scope_id = ? AND entity = ? AND entity_id = ? AND field = ?`,
		scope, entity, id, field).Scan(&v)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return ""
	}
	return v
}

// stringField reads a string value for server-built text (notifications). A
// ciphertext value (OpenSpec `e2ee`) becomes e2ee.Placeholder: the server cannot
// read it and must never show the envelope to people.
func (s *Service) stringField(ctx context.Context, scope, entity, id, field string) string {
	var out string
	if raw := s.rawField(ctx, scope, entity, id, field); raw != "" {
		_ = json.Unmarshal([]byte(raw), &out)
	}
	return e2ee.Display(out)
}
