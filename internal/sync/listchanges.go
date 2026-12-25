package sync

import (
	"context"
	"encoding/json"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/notify"
	"github.com/OpenTodoApp/opentodo/internal/store"
)

// arrangementFields only place a task in its list: a change of these alone is
// not a change anyone is told about, as it is not unread in Updates
// (activity-feed, quiet-unread D1).
var arrangementFields = map[string]bool{"position": true, "parent_id": true, "section_id": true}

// emitListChanges hands one notify.ListChanged per recipient and project to
// the sinks for the tasks a committed batch changed in shared projects
// (OpenSpec change shared-list-alerts, design D2 and D3). The recipients are
// the accounts that can see the project's scope, follow the project with
// project_prefs.notify_changes and are not the batch's author. A task counts
// for its project_id; a comment counts for its task. Best effort: it reads
// the stored state and never fails the batch.
func (s *Service) emitListChanges(ctx context.Context, author string, at int64, changes []Change) {
	if len(s.sinks) == 0 || !slices.ContainsFunc(changes, func(c Change) bool { return strings.HasPrefix(c.ScopeID, "project:") }) {
		return
	}
	// The projects anyone follows: few, and none on most servers, so a batch
	// costs one query unless it touches one of them.
	followed, err := store.AppendRows(ctx, s.db, nil, store.ScanString, `SELECT DISTINCT entity_id FROM scope_fields
		WHERE entity = 'project_prefs' AND field = 'notify_changes' AND value = 'true'`)
	if err != nil || len(followed) == 0 {
		return
	}
	type list struct {
		scope string
		tasks []string
		seen  map[string]bool
	}
	lists := map[string]*list{}
	var order []string
	add := func(scope, taskID string) {
		if taskID == "" {
			return
		}
		pid := StringOf(json.RawMessage(s.rawField(ctx, scope, "task", taskID, "project_id")))
		if pid == "" {
			pid = strings.TrimPrefix(scope, "project:")
		}
		if !slices.Contains(followed, pid) {
			return
		}
		l := lists[pid]
		if l == nil {
			l = &list{scope: scope, seen: map[string]bool{}}
			lists[pid] = l
			order = append(order, pid)
		}
		if !l.seen[taskID] {
			l.seen[taskID] = true
			l.tasks = append(l.tasks, taskID)
		}
	}
	for _, c := range changes {
		if !strings.HasPrefix(c.ScopeID, "project:") {
			continue
		}
		switch c.Entity {
		case "task":
			if arrangementOnly(c) {
				continue
			}
			add(c.ScopeID, c.EntityID)
		case "comment":
			if _, created := c.Fields["created_at"]; !created {
				continue
			}
			add(c.ScopeID, StringOf(json.RawMessage(s.rawField(ctx, c.ScopeID, "comment", c.EntityID, "task_id"))))
		}
	}
	actorName, loaded := "", false
	for _, pid := range order {
		l := lists[pid]
		if !IsNull(json.RawMessage(s.rawField(ctx, l.scope, "project", pid, "deleted_at"))) {
			continue
		}
		recipients, err := s.listFollowers(ctx, l.scope, pid, author)
		if err != nil || len(recipients) == 0 {
			continue
		}
		if !loaded {
			actorName, loaded = s.userName(ctx, author), true
		}
		name := s.stringField(ctx, l.scope, "project", pid, "name")
		var titles []string
		for _, id := range l.tasks[:min(len(l.tasks), notify.MaxListTitles)] {
			titles = append(titles, s.stringField(ctx, l.scope, "task", id, "title"))
		}
		for _, r := range recipients {
			s.sinks.ListChanged(ctx, notify.ListChanged{RecipientID: r, ProjectID: pid, ProjectName: name, ActorID: author,
				ActorName: actorName, TaskIDs: append([]string(nil), l.tasks...), TaskTitles: append([]string(nil), titles...), At: at})
		}
	}
}

// arrangementOnly reports whether a task change only placed the task (its
// order, its parent or its section).
func arrangementOnly(c Change) bool {
	if len(c.Fields) == 0 {
		return true
	}
	for f := range c.Fields {
		if !arrangementFields[f] {
			return false
		}
	}
	return true
}

// listFollowers lists the accounts that follow project pid with
// project_prefs.notify_changes on and can see scope, never author.
func (s *Service) listFollowers(ctx context.Context, scope, pid, author string) ([]string, error) {
	on, err := store.AppendRows(ctx, s.db, nil, store.ScanString, `SELECT scope_id FROM scope_fields
		WHERE entity = 'project_prefs' AND entity_id = ? AND field = 'notify_changes' AND value = 'true'`, pid)
	if err != nil || len(on) == 0 {
		return nil, err
	}
	members, err := scopeUsers(ctx, s.db, scope)
	if err != nil {
		return nil, err
	}
	member := make(map[string]bool, len(members))
	for _, m := range members {
		member[m] = true
	}
	var out []string
	for _, sc := range on {
		uid, ok := strings.CutPrefix(sc, "user:")
		if ok && uid != author && member[uid] {
			out = append(out, uid)
		}
	}
	return out, nil
}
