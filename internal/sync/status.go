package sync

import (
	"context"
	"encoding/json"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/notify"
)

// emitStatus hands one notify.StatusChanged event per task whose completion
// changed in a committed batch (completed_at from null to a value, or back) to
// the task's assignee when that is someone other than the batch's author and
// the task is not deleted (OpenSpec change assignee-notifications, design D1).
// A new occurrence record of a repeating task is the completion of that
// occurrence; a skipped occurrence and a task created already completed are
// not status changes. Every completion is also handed to the sinks as a
// notify.Completed, whoever is assigned. Best effort: it reads the stored state
// and never fails the batch.
func (s *Service) emitStatus(ctx context.Context, author string, at int64, changes []Change) {
	if len(s.sinks) == 0 {
		return
	}
	actorName, loaded := "", false
	for _, c := range changes {
		if c.Entity == "reminder" {
			s.emitSettled(ctx, at, c)
			continue
		}
		if c.Entity != "task" {
			continue
		}
		fc, ok := c.Fields["completed_at"]
		if !ok || IsNull(fc.From) == IsNull(fc.To) {
			continue
		}
		if !IsNull(json.RawMessage(s.rawField(ctx, c.ScopeID, "task", c.EntityID, "deleted_at"))) {
			continue
		}
		// A skipped occurrence is not a completion.
		if s.rawField(ctx, c.ScopeID, "task", c.EntityID, "skipped") == "true" {
			continue
		}
		// A task created already completed (an import, a copy) changed nobody's
		// work; a new occurrence record is the completion of that occurrence.
		_, created := c.Fields["created_at"]
		_, record := c.Fields["series_id"]
		if created && !record {
			continue
		}
		if IsNull(fc.From) {
			// Every completion, for the sinks that withdraw what it made stale
			// (withdraw-reminder-pushes): a reminder's notification on other devices.
			var series string
			if record {
				series = StringOf(c.Fields["series_id"].To)
			}
			s.sinks.TaskCompleted(ctx, notify.Completed{TaskID: c.EntityID, SeriesID: series, At: at})
		}
		assignee := StringOf(json.RawMessage(s.rawField(ctx, c.ScopeID, "task", c.EntityID, "assignee_id")))
		if assignee == "" || assignee == author {
			continue
		}
		if !loaded {
			actorName, loaded = s.userName(ctx, author), true
		}
		e := notify.StatusChanged{AssigneeID: assignee, ActorID: author, ActorName: actorName, TaskID: c.EntityID,
			Completed: IsNull(fc.From), At: at}
		e.TaskTitle = s.stringField(ctx, c.ScopeID, "task", c.EntityID, "title")
		e.ProjectID, e.ProjectName = s.taskProject(ctx, c.ScopeID, c.EntityID)
		s.sinks.StatusChanged(ctx, e)
	}
}

// emitSettled hands the sinks a notify.ReminderSettled when a reminder that was
// pushed is dismissed (dismissed_at from null to a value) or
// snoozed (delivered_at back to null, as a snooze re-arms it), so its
// notification on the owner's other devices closes (GitHub issue #3427).
// Location reminders are left out: they are never pushed.
func (s *Service) emitSettled(ctx context.Context, at int64, c Change) {
	user, ok := strings.CutPrefix(c.ScopeID, "user:")
	if !ok || c.UserID != user {
		return
	}
	delivered := func(raw json.RawMessage) bool {
		var ms float64
		return json.Unmarshal(raw, &ms) == nil && ms > 0
	}
	settled := false
	if d, ok := c.Fields["dismissed_at"]; ok && IsNull(d.From) && !IsNull(d.To) {
		settled = delivered(json.RawMessage(s.rawField(ctx, c.ScopeID, "reminder", c.EntityID, "delivered_at")))
	}
	if d, ok := c.Fields["delivered_at"]; ok && !IsNull(d.From) && IsNull(d.To) {
		settled = settled || delivered(d.From)
	}
	if !settled {
		return
	}
	if k := s.rawField(ctx, c.ScopeID, "reminder", c.EntityID, "kind"); k == `"arrive"` || k == `"leave"` {
		return
	}
	task := StringOf(json.RawMessage(s.rawField(ctx, c.ScopeID, "reminder", c.EntityID, "task_id")))
	if task == "" {
		return
	}
	s.sinks.ReminderSettled(ctx, notify.ReminderSettled{UserID: user, TaskID: task, At: at})
}
