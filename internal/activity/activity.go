// Package activity turns operations from the op log into human-readable,
// attributed events (OpenSpec change `comments-and-activity`, design D4). It is
// pure: the caller reads the ops (sync.Service.ActivityOps) and decides who may
// see them. web/src/lib/activity.ts implements the same rule; both test suites
// run testdata/activity_fixture.json so the two can never drift apart.
//
// The rule:
//
//  1. Only task, project, comment and time_entry ops count; others are ignored, and so are
//     opaque document fields (Opaque: task.notes_doc, collaborative-rich-text),
//     whose readable projection (description) travels in the same batch, a
//     task's note_mentions (they travel with that edit) and a comment's
//     reactions.<account> (editor-everywhere) and a time entry's note
//     (workspace-activity D3: it may be encrypted and never reaches an event).
//  2. Ops are ordered by (ts, device), keeping input (seq) order for ties, which
//     is the order last-writer-wins resolves them in.
//  3. Each op's old value is the previous value of the same field in that order
//     (or the caller's prior value, or null).
//  4. Ops by the same actor on the same entity whose ts is within Window of the
//     first op of that actor's open group for the entity join that group; any
//     other op opens a new group (and closes the previous one for that key).
//     A public link's ops (device public:…) group apart from the creator's own
//     and carry their device on the event (public-links D6).
//  5. A group becomes one event, classified by the fields it touched (see
//     classify). A group that changed nothing (every new value equals its old
//     value) and created nothing is dropped.
package activity

import (
	"bytes"
	"encoding/json"
	"sort"
	"strings"
)

// PublicDevicePrefix marks a public link's ops (mirrors sync.PublicDevicePrefix).
const PublicDevicePrefix = "public:"

// PageDevicePrefix marks a task page's guest ops (mirrors sync.PageDevicePrefix,
// OpenSpec task-pages D5); they group apart like a public link's.
const PageDevicePrefix = "page:"

// RuleDevicePrefix marks an automation rule's ops (mirrors sync.RuleDevicePrefix,
// OpenSpec automation-rules); they group apart and read as the rule's event.
const RuleDevicePrefix = "rule:"

// FormDevicePrefix marks a request form's ops (mirrors sync.FormDevicePrefix,
// OpenSpec desk-forms D5); they group apart like a task page's.
const FormDevicePrefix = "form:"

// guestDevice reports a device whose ops form their own groups (a guest's, or
// an automation rule's).
func guestDevice(device string) bool {
	return strings.HasPrefix(device, PublicDevicePrefix) || strings.HasPrefix(device, PageDevicePrefix) ||
		strings.HasPrefix(device, RuleDevicePrefix) || strings.HasPrefix(device, FormDevicePrefix)
}

// Window folds quick consecutive ops by one actor on one entity into one event.
const Window = 5000 // ms

// Op is one operation as the activity rule needs it.
type Op struct {
	ID       string          `json:"id"`
	Seq      int64           `json:"seq,omitempty"`
	Actor    string          `json:"actor"`
	Entity   string          `json:"entity"`
	EntityID string          `json:"entityId"`
	Field    string          `json:"field"`
	Value    json.RawMessage `json:"value"`
	TS       int64           `json:"ts"`
	Device   string          `json:"device"`
}

// Change is one field's transition inside an event.
type Change struct {
	Field string          `json:"field"`
	From  json.RawMessage `json:"from"`
	To    json.RawMessage `json:"to"`
}

// Event is one attributed change. ID is the id of the group's first op, so a
// device that derived the same group locally recognises it. TaskID is the task
// itself for task events and the commented task for comment events. Changes are
// sorted by field and empty for comment events (the thread shows the comment).
type Event struct {
	ID       string   `json:"id"`
	Kind     string   `json:"kind"`
	Actor    string   `json:"actor"`
	Entity   string   `json:"entity"`
	EntityID string   `json:"entityId"`
	TaskID   string   `json:"taskId,omitempty"`
	TS       int64    `json:"ts"`
	OpIDs    []string `json:"opIds"`
	Changes  []Change `json:"changes"`
	// Minutes is the tracked length of a time entry's event, rounded to whole
	// minutes (workspace-activity D3); absent for every other event.
	Minutes *int64 `json:"minutes,omitempty"`
	// Device is set only for a public link's ticks (public:<link-id>,
	// OpenSpec `public-links` D6) and a task page's guest writes
	// (page:<page-id>, task-pages D5): those form their own groups and read
	// "Public link" or "<name> (guest, task page)" instead of the creator's name.
	Device string `json:"device,omitempty"`
}

// Event kinds.
const (
	KindCreated     = "created"
	KindCompleted   = "completed"
	KindReopened    = "reopened"
	KindDeleted     = "deleted"
	KindRestored    = "restored"
	KindRescheduled = "rescheduled"
	KindAssigned    = "assigned"
	KindUnassigned  = "unassigned"
	KindMoved       = "moved"
	// KindDependencies: the task's blocked_by list changed (task-dependencies D8).
	KindDependencies   = "dependencies"
	KindArchived       = "archived"
	KindUnarchived     = "unarchived"
	KindEdited         = "edited"
	KindCommented      = "commented"
	KindCommentEdited  = "comment_edited"
	KindCommentDeleted = "comment_deleted"
	// KindTimeTracked: a time entry was logged or a running one ended;
	// KindTimeChanged: an ended entry was edited or deleted (workspace-activity D3).
	KindTimeTracked = "time_tracked"
	KindTimeChanged = "time_changed"
)

var counted = map[string]bool{"task": true, "project": true, "comment": true, "time_entry": true}

// Opaque lists "entity.field" pairs that never appear in events: encoded
// documents (internal/sync DocFields). Kept here because sync imports activity.
var Opaque = map[string]bool{"task.notes_doc": true, "project.notes_doc": true, "note.notes_doc": true}

// quiet reports ops that never form or join an event (editor-everywhere): a
// comment's reactions, a pending append (notes-overview D13: the folded
// description is the readable change) and a task's note_mentions, which travel with the note
// edit whose description projection already makes the event.
func quiet(op Op) bool {
	return Opaque[op.Entity+"."+op.Field] || (op.Entity == "task" && op.Field == "note_mentions") ||
		(op.Entity == "comment" && strings.HasPrefix(op.Field, "reactions.")) || strings.HasPrefix(op.Field, "appends.") ||
		(op.Entity == "time_entry" && op.Field == "note") ||
		(op.Entity == "comment" && (op.Field == "note_id" || op.Field == "anchor" || op.Field == "resolved_at"))
}

// onNotes lists the comments of ops that are on a standalone note's passage
// (note-passage-comments D5): they belong to the note, not the project's activity.
func onNotes(ops []Op) map[string]bool {
	out := map[string]bool{}
	for _, op := range ops {
		if op.Entity == "comment" && op.Field == "note_id" && string(op.Value) != "null" {
			out[op.EntityID] = true
		}
	}
	return out
}

type group struct {
	ev      Event
	order   []string
	changes map[string]*Change
	// start and end are a time entry's started_at and ended_at after the
	// group's last op.
	start, end json.RawMessage
}

// Derive applies the rule to ops (given in seq order) and returns the events
// oldest first. prior optionally supplies old values keyed by Key.
func Derive(ops []Op, prior map[string]json.RawMessage) []Event {
	list := make([]Op, 0, len(ops))
	// parentTask maps a comment or a time entry to its task.
	parentTask := map[string]string{}
	notes := onNotes(ops)
	for _, op := range ops {
		if !counted[op.Entity] || quiet(op) || (op.Entity == "comment" && notes[op.EntityID]) {
			continue
		}
		list = append(list, op)
		if (op.Entity == "comment" || op.Entity == "time_entry") && op.Field == "task_id" {
			var t string
			_ = json.Unmarshal(op.Value, &t)
			parentTask[op.Entity+":"+op.EntityID] = t
		}
	}
	sort.SliceStable(list, func(i, j int) bool {
		if list[i].TS != list[j].TS {
			return list[i].TS < list[j].TS
		}
		return list[i].Device < list[j].Device
	})
	last := map[string]json.RawMessage{}
	value := func(fk string) json.RawMessage {
		if v, ok := last[fk]; ok {
			return v
		}
		if v, ok := prior[fk]; ok {
			return v
		}
		return json.RawMessage("null")
	}
	open := map[string]*group{}
	var groups []*group
	for _, op := range list {
		fk := Key(op.Entity, op.EntityID, op.Field)
		from, ok := last[fk]
		if !ok {
			if from, ok = prior[fk]; !ok {
				from = json.RawMessage("null")
			}
		}
		last[fk] = op.Value
		gk := op.Actor + "\x00" + op.Entity + "\x00" + op.EntityID
		public := ""
		if guestDevice(op.Device) {
			public = op.Device
			gk += "\x00" + public
		}
		g := open[gk]
		if g == nil || op.TS-g.ev.TS > Window {
			g = &group{ev: Event{ID: op.ID, Actor: op.Actor, Entity: op.Entity, EntityID: op.EntityID, TS: op.TS, OpIDs: []string{}, Device: public}, changes: map[string]*Change{}}
			open[gk] = g
			groups = append(groups, g)
		}
		g.ev.OpIDs = append(g.ev.OpIDs, op.ID)
		c := g.changes[op.Field]
		if c == nil {
			c = &Change{Field: op.Field, From: compact(from)}
			g.changes[op.Field] = c
			g.order = append(g.order, op.Field)
		}
		c.To = compact(op.Value)
		if op.Entity == "time_entry" {
			g.start = value(Key(op.Entity, op.EntityID, "started_at"))
			g.end = value(Key(op.Entity, op.EntityID, "ended_at"))
		}
	}
	out := make([]Event, 0, len(groups))
	for _, g := range groups {
		ev, keep := finish(g, parentTask)
		if keep {
			out = append(out, ev)
		}
	}
	return out
}

// Key identifies a field of an entity for prior values.
func Key(entity, id, field string) string { return entity + ":" + id + ":" + field }

func finish(g *group, parentTask map[string]string) (Event, bool) {
	ev := g.ev
	fields := append([]string(nil), g.order...)
	sort.Strings(fields)
	changed := false
	for _, f := range fields {
		c := g.changes[f]
		if !bytes.Equal(c.From, c.To) {
			changed = true
		}
		ev.Changes = append(ev.Changes, *c)
	}
	has := func(f string) bool { return g.changes[f] != nil }
	isNull := func(f string) bool { return string(g.changes[f].To) == "null" }
	switch ev.Entity {
	case "comment":
		ev.TaskID = parentTask["comment:"+ev.EntityID]
		switch {
		case has("created_at") || has("author_id") || has("task_id"):
			ev.Kind = KindCommented
		case has("deleted_at") && !isNull("deleted_at"):
			ev.Kind = KindCommentDeleted
		default:
			ev.Kind = KindCommentEdited
		}
		ev.Changes = []Change{}
	case "time_entry":
		return finishTime(ev, g, changed, parentTask)
	default:
		if ev.Entity == "task" {
			ev.TaskID = ev.EntityID
		}
		switch {
		// An occurrence record written already completed is a completion, not a new task (#4203).
		case has("created_at") && has("series_id") && has("completed_at") && !isNull("completed_at") && !isNull("series_id"):
			ev.Kind = KindCompleted
		case has("created_at"):
			ev.Kind = KindCreated
		case has("completed_at"):
			ev.Kind = pick(isNull("completed_at"), KindReopened, KindCompleted)
		case has("deleted_at"):
			ev.Kind = pick(isNull("deleted_at"), KindRestored, KindDeleted)
		case has("due"):
			ev.Kind = KindRescheduled
		case has("assignee_id"):
			ev.Kind = pick(isNull("assignee_id"), KindUnassigned, KindAssigned)
		case has("project_id"):
			ev.Kind = KindMoved
		case has("blocked_by"):
			ev.Kind = KindDependencies
		case has("archived"):
			ev.Kind = pick(string(g.changes["archived"].To) == "true", KindArchived, KindUnarchived)
		default:
			ev.Kind = KindEdited
		}
	}
	if !changed && ev.Kind != KindCreated && ev.Kind != KindCommented {
		return ev, false
	}
	return ev, true
}

// finishTime classifies a time entry's group (workspace-activity D3): a
// running entry has no event; logging an ended entry or ending a running one is
// time_tracked; any other change, deletion included, is time_changed.
func finishTime(ev Event, g *group, changed bool, parentTask map[string]string) (Event, bool) {
	ev.TaskID = parentTask["time_entry:"+ev.EntityID]
	var start, end *int64
	_ = json.Unmarshal(g.start, &start)
	_ = json.Unmarshal(g.end, &end)
	if end == nil || !changed {
		return ev, false
	}
	if start != nil {
		m := max((*end-*start+30000)/60000, 0)
		ev.Minutes = &m
	}
	ended := g.changes["ended_at"]
	if g.changes["created_at"] != nil || (ended != nil && string(ended.From) == "null") {
		ev.Kind = KindTimeTracked
	} else {
		ev.Kind = KindTimeChanged
	}
	return ev, true
}

func pick(cond bool, a, b string) string {
	if cond {
		return a
	}
	return b
}

func compact(v json.RawMessage) json.RawMessage {
	if len(v) == 0 {
		return json.RawMessage("null")
	}
	var buf bytes.Buffer
	if err := json.Compact(&buf, v); err != nil {
		return v
	}
	return buf.Bytes()
}

// Newest orders events newest first: by ts, then id, both descending.
func Newest(events []Event) {
	sort.SliceStable(events, func(i, j int) bool {
		if events[i].TS != events[j].TS {
			return events[i].TS > events[j].TS
		}
		return events[i].ID > events[j].ID
	})
}
