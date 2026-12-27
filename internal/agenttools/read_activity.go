package agenttools

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/activity"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// ---- list_activity (OpenSpec change mcp-activity-changes) ----
//
// What changed since a moment, without reading every task (#3561): the events
// of the workspace activity log (the same derivation, paging and scopes as
// GET /api/v1/workspaces/{id}/activity), across the user's workspaces or one.
// Read-only. Projects kept away from assistants never show (design D2), and
// changed values are user text: they travel inside untrusted_text, ciphertext
// reads as the placeholder and long values are cut (design D3).

// activityValueMax caps one changed value's text in a result (runes).
const activityValueMax = 500

func init() {
	register(tool{
		def: readDef("list_activity", "List recent changes",
			"List what changed in the user's tasks and projects, newest first: created, completed, reopened, rescheduled, moved, assigned, edited, commented, time tracked and so on, by anyone (the user, other members, assistants). "+
				"Use since to ask what changed after a moment (\"since yesterday\") instead of reading every task. Each event names its kind, who made it, the task or project, and for edits the fields with their old and new values. "+
				"Comments are listed as events without their text (get_task returns it). Standalone notes are not included. Paged: pass next_cursor back as cursor.",
			object(nil, map[string]any{
				"since":      map[string]any{"type": "string", "description": "Only changes at or after this moment: an RFC 3339 time, or a date (YYYY-MM-DD, local midnight in timezone)."},
				"until":      map[string]any{"type": "string", "description": "Only changes at or before this moment: an RFC 3339 time, or a date (YYYY-MM-DD, the end of that local day in timezone)."},
				"timezone":   timezoneProp,
				"workspace":  workspaceProp,
				"project_id": map[string]any{"type": "string", "description": "Only this project's changes. \"inbox\" names the Inbox."},
				"kinds": map[string]any{"type": "array", "uniqueItems": true, "maxItems": len(activity.FeedKinds), "items": map[string]any{"type": "string", "enum": activity.FeedKinds},
					"description": "Only these kinds of change (any of them): completed (also reopened), created, commented, assigned, rescheduled, time, other (edits, moves, deletions)."},
				"by":     map[string]any{"type": "string", "enum": []string{"anyone", "me", "others"}, "default": "anyone", "description": "Only the user's own changes (me, including their assistants), or only other members' (others)."},
				"limit":  map[string]any{"type": "integer", "minimum": 1, "maximum": MaxItems, "description": "Maximum number of events to return (default and maximum 200)."},
				"cursor": cursorProp,
			})),
		read: (*Registry).listActivity,
	})
}

type activityChange struct {
	Field string          `json:"field"`
	From  json.RawMessage `json:"from"`
	To    json.RawMessage `json:"to"`
}

type activityText struct {
	Task    string           `json:"task,omitempty"`
	Project string           `json:"project,omitempty"`
	By      string           `json:"by"`
	Changes []activityChange `json:"changes"`
}

type activityOut struct {
	ID        string       `json:"id"`
	At        *string      `json:"at"`
	Kind      string       `json:"kind"`
	Category  string       `json:"category"`
	Entity    string       `json:"entity"`
	EntityID  string       `json:"entity_id"`
	TaskID    *string      `json:"task_id"`
	ProjectID *string      `json:"project_id"`
	ActorID   string       `json:"actor_id"`
	ByYou     bool         `json:"by_you"`
	Minutes   *int64       `json:"minutes,omitempty"`
	Untrusted activityText `json:"untrusted_text"`
}

// activityBound reads since or until: an RFC 3339 time or a local day (until:
// the last millisecond of that day).
func (a args) activityBound(name string, loc *time.Location, end bool) (int64, bool, error) {
	v, err := a.str(name)
	if err != nil || v == "" {
		return 0, false, err
	}
	if d, err := time.ParseInLocation("2006-01-02", v, loc); err == nil && d.Format("2006-01-02") == v {
		if end {
			return d.AddDate(0, 0, 1).UnixMilli() - 1, true, nil
		}
		return d.UnixMilli(), true, nil
	}
	t, err := time.Parse(time.RFC3339, v)
	if err != nil {
		return 0, false, argErr(name + ": must be an RFC 3339 time or a date (YYYY-MM-DD)")
	}
	return t.UnixMilli(), true, nil
}

func (r *Registry) listActivity(ctx context.Context, userID string, a args) (map[string]any, error) {
	if err := a.only("", "since", "until", "timezone", "workspace", "project_id", "kinds", "by", "limit", "cursor"); err != nil {
		return nil, err
	}
	loc, err := a.location()
	if err != nil {
		return nil, err
	}
	f, by, err := a.activityFilter(userID, loc)
	if err != nil {
		return nil, err
	}
	limit, err := a.limit()
	if err != nil {
		return nil, err
	}
	cursor, err := a.str("cursor")
	if err != nil {
		return nil, err
	}
	project, err := a.str("project_id")
	if err != nil {
		return nil, err
	}
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	ws, err := snap.resolveWorkspace("workspace", mustStr(a, "workspace"))
	if err != nil {
		return nil, err
	}
	// Every project ever seen, Trash included, so a deleted project's events
	// still show unless it is kept away from assistants (design D2).
	allProjects, err := r.list(ctx, userID, "project", true)
	if err != nil {
		return nil, err
	}
	kept, err := r.keptAway(ctx, allProjects)
	if err != nil {
		return nil, err
	}
	names := map[string]string{}
	for _, p := range allProjects {
		if id := p.String("id"); !kept[id] {
			names[id] = str(p, "name")
		}
	}
	projects := map[string]bool{}
	switch {
	case project == "inbox":
		projects[""] = true
	case project != "":
		if _, ok := names[project]; !ok {
			return nil, &ToolError{Message: "project not found: " + project}
		}
		projects[project] = true
	}
	open := func(upTo int64) (*opsync.FeedReader, error) {
		if ws != "" {
			return r.sync.WorkspaceReader(ctx, userID, ws, projects, f.From, upTo)
		}
		return r.sync.ActivityReader(ctx, userID, projects, f.From, upTo)
	}
	others := by == "others"
	// Kept-away projects and (for by: others) the user's own events are
	// dropped inside the page, so paging stays exact (design D2).
	f.Also = func(e activity.Event, pid string) bool {
		if pid != "" {
			if _, ok := names[pid]; !ok {
				return false
			}
		}
		return !others || e.Actor != userID
	}
	page, next, projectOf, err := opsync.FeedPage(ctx, open, f, cursor, limit)
	if errors.Is(err, activity.ErrBadCursor) {
		return nil, argErr("cursor: must be a next_cursor returned by list_activity")
	}
	if err != nil {
		return nil, err
	}
	tasks := map[string]opsync.Entity{}
	for _, t := range snap.tasks {
		tasks[t.String("id")] = t
	}
	actors := make([]string, 0, len(page))
	for _, e := range page {
		actors = append(actors, e.Actor)
	}
	people := r.sync.UserNames(ctx, actors)
	out := make([]activityOut, 0, len(page))
	for _, e := range page {
		pid := projectOf[e.ID]
		o := activityOut{ID: e.ID, At: isoTime(float64(e.TS)), Kind: e.Kind, Category: activity.FeedKindOf(e.Kind), Entity: e.Entity, EntityID: e.EntityID,
			TaskID: nullableStr(e.TaskID), ProjectID: nullableStr(pid), ActorID: e.Actor, ByYou: e.Actor == userID, Minutes: e.Minutes,
			Untrusted: activityText{By: e2ee.Display(people[e.Actor]), Changes: []activityChange{}}}
		if o.ByYou {
			o.Untrusted.By = "you"
		}
		if pid == "" {
			o.Untrusted.Project = "Inbox"
		} else {
			o.Untrusted.Project = names[pid]
		}
		if e.TaskID != "" {
			if t, ok := tasks[e.TaskID]; ok {
				o.Untrusted.Task = str(t, "title")
			} else if t, err := r.get(ctx, userID, "task", e.TaskID); err == nil && t != nil {
				o.Untrusted.Task = str(t, "title")
			}
		}
		for _, ch := range e.Changes {
			o.Untrusted.Changes = append(o.Untrusted.Changes, activityChange{Field: ch.Field, From: shownValue(ch.From), To: shownValue(ch.To)})
		}
		out = append(out, o)
	}
	return map[string]any{"events": out, "next_cursor": nullable(next), "server_time": r.serverTime()}, nil
}

func nullableStr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func mustStr(a args, name string) string {
	v, _ := a.str(name)
	return v
}

// shownValue is a changed value as an assistant may see it: ciphertext reads
// as the placeholder and a string longer than activityValueMax is cut, at any
// depth (a list of labels, a rule).
func shownValue(raw json.RawMessage) json.RawMessage {
	if len(raw) == 0 {
		return json.RawMessage("null")
	}
	var v any
	if json.Unmarshal(raw, &v) != nil {
		return json.RawMessage("null")
	}
	out, err := json.Marshal(shownAny(v))
	if err != nil {
		return json.RawMessage("null")
	}
	return out
}

func shownAny(v any) any {
	switch x := v.(type) {
	case string:
		x = e2ee.Display(x)
		if utf8.RuneCountInString(x) > activityValueMax {
			x = string([]rune(x)[:activityValueMax]) + "…"
		}
		return x
	case []any:
		for i := range x {
			x[i] = shownAny(x[i])
		}
		return x
	case map[string]any:
		for k := range x {
			x[k] = shownAny(x[k])
		}
		return x
	}
	return v
}

// activityFilter reads since, until, kinds and by.
func (a args) activityFilter(userID string, loc *time.Location) (opsync.FeedFilter, string, error) {
	f := opsync.FeedFilter{Kinds: map[string]bool{}, From: math.MinInt64, To: math.MaxInt64}
	if ms, ok, err := a.activityBound("since", loc, false); err != nil {
		return f, "", err
	} else if ok {
		f.From = ms
	}
	if ms, ok, err := a.activityBound("until", loc, true); err != nil {
		return f, "", err
	} else if ok {
		f.To = ms
	}
	if f.From > f.To {
		return f, "", argErr("until: must not be before since")
	}
	if a.present("kinds") {
		var kinds []string
		if json.Unmarshal(a["kinds"], &kinds) != nil {
			return f, "", argErr("kinds: must be an array of " + strings.Join(activity.FeedKinds, ", "))
		}
		for _, k := range kinds {
			if !activity.KnownFeedKind(k) {
				return f, "", argErr("kinds: " + k + " is not one of " + strings.Join(activity.FeedKinds, ", "))
			}
			f.Kinds[k] = true
		}
	}
	by, err := a.str("by")
	if err != nil {
		return f, "", err
	}
	switch by {
	case "", "anyone", "others":
	case "me":
		f.Actor = userID
	default:
		return f, "", argErr("by: must be anyone, me or others")
	}
	return f, by, nil
}
