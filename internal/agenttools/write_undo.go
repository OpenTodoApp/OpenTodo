package agenttools

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// ---- undo_write (OpenSpec change mcp-undo-write, #3506) ----
//
// An assistant takes back one of its own write calls by the write_id the call
// answered (design D1). The call's ops are read back from the op log (device
// agent:<this token>, the call's timestamp, its seq window); for each field
// the value before the call is restored as a new op, and a field changed again
// since is left alone and reported (design D3), as the app's Undo does. An
// entity the call created goes to the Trash. Without confirm the tool only
// previews; with it the restore is one ordinary write through the gate, the
// limits, the audit and Apply (design D2). Only this token's writes of the
// last UndoWindow can be undone, in reach of the user's current access, and
// never in a project kept away from assistants (design D4).

// UndoWindow is how far back a write can be undone.
const UndoWindow = 7 * 24 * time.Hour

// writeID names one write call: its op timestamp and the seq window its ops
// were stored in (contiguous, ending at Seq).
type writeID struct {
	TS, Seq int64
	N       int
}

func (w writeID) String() string { return fmt.Sprintf("w1.%d.%d.%d", w.TS, w.Seq, w.N) }

func parseWriteID(s string) (writeID, bool) {
	parts := strings.Split(strings.TrimSpace(s), ".")
	if len(parts) != 4 || parts[0] != "w1" {
		return writeID{}, false
	}
	ts, e1 := strconv.ParseInt(parts[1], 10, 64)
	seq, e2 := strconv.ParseInt(parts[2], 10, 64)
	n, e3 := strconv.Atoi(parts[3])
	if e1 != nil || e2 != nil || e3 != nil || ts <= 0 || seq <= 0 || n <= 0 || n > opsync.MaxWriteOps {
		return writeID{}, false
	}
	return writeID{TS: ts, Seq: seq, N: n}, true
}

// undoSlack widens the seq window for ops the same transaction stored besides
// the counted ones (a trashed task's subtasks follow it).
const undoSlack = 64

func init() {
	register(tool{def: func(Caller) Definition {
		return writeDef("undo_write", "Undo one of your writes",
			"Take back one of your own earlier write calls by the write_id it returned (within 7 days): every field it changed gets its earlier value back, and what it created goes to the Trash. "+
				"A field changed again since, by anyone, is left as it is and reported. Without confirm this only previews what would be restored and changes nothing: show the preview to the user, and call again with confirm true only after they agree. "+
				"The undo is itself a write with its own write_id.",
			object([]string{"write_id"}, map[string]any{
				"write_id": map[string]any{"type": "string", "description": "The write_id an earlier write call of yours returned."},
				"confirm":  map[string]any{"type": "boolean", "default": false, "description": "true: restore now. false or absent: preview only."},
			}), true, false, nil, false)
	}, plan: (*Registry).planUndoWrite})
}

// undoField is one field of the preview.
type undoField struct {
	Entity   string `json:"entity"`
	EntityID string `json:"entity_id"`
	Field    string `json:"field"`
	// Status: restore (will be or was restored), trash (an entity the write
	// created goes to the Trash), changed_since (changed again after the
	// write: left as it is), not_undoable (a note's collaborative text).
	Status    string    `json:"status"`
	Untrusted undoValue `json:"untrusted_text"`
}

type undoValue struct {
	Current json.RawMessage `json:"current"`
	Restore json.RawMessage `json:"restore,omitempty"`
}

func undoErr(msg string) *ToolError {
	return &ToolError{Code: "not_found", Message: msg + "; nothing was changed"}
}

func (r *Registry) planUndoWrite(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "write_id", "confirm"); err != nil {
		return Plan{}, err
	}
	raw0, err := a.str("write_id")
	if err != nil || raw0 == "" {
		return Plan{}, argErr("write_id: the write_id of one of your earlier write calls is required")
	}
	w, ok := parseWriteID(raw0)
	if !ok {
		return Plan{}, argErr("write_id: not a write_id returned by a write tool")
	}
	confirm, err := a.boolean("confirm")
	if err != nil {
		return Plan{}, err
	}
	if c.TokenID == "" || c.Scope != ScopeAgent {
		return Plan{}, toolErr(DeniedByScope, denialMessage(DeniedByScope))
	}
	now := r.now()
	if time.UnixMilli(w.TS).Before(now.Add(-UndoWindow)) {
		return Plan{}, undoErr("that write is more than 7 days old and can no longer be undone here (the task's history in the app still can)")
	}
	ops, err := r.sync.WriteOps(ctx, c.UserID, c.Device(), w.TS, w.Seq, min(w.N+undoSlack, opsync.MaxWriteOps))
	if errors.Is(err, opsync.ErrWriteOpsRange) {
		return Plan{}, argErr("write_id: not a write_id returned by a write tool")
	}
	if err != nil {
		return Plan{}, err
	}
	if len(ops) == 0 {
		return Plan{}, undoErr("no write of yours has that write_id (another token's writes, and changes you can no longer see, cannot be undone)")
	}
	// Projects kept away from assistants, Trash included (design D4).
	allProjects, err := r.list(ctx, c.UserID, "project", true)
	if err != nil {
		return Plan{}, err
	}
	kept, err := r.keptAway(ctx, allProjects)
	if err != nil {
		return Plan{}, err
	}
	people, err := r.book(ctx, c.UserID)
	if err != nil {
		return Plan{}, err
	}
	type key struct{ entity, id string }
	byEntity := map[key][]opsync.Op{}
	var order []key
	for _, o := range ops {
		k := key{o.Entity, o.EntityID}
		if _, seen := byEntity[k]; !seen {
			order = append(order, k)
		}
		byEntity[k] = append(byEntity[k], o)
	}
	var fields []undoField
	var cs ChangeSet
	for _, k := range order {
		cur, err := r.get(ctx, c.UserID, k.entity, k.id)
		if err != nil {
			return Plan{}, err
		}
		if cur == nil || !undoShown(c, people, k.entity, cur) {
			return Plan{}, undoErr("something that write changed is no longer visible to you")
		}
		if pid, err := r.projectOfEntity(ctx, c.UserID, k.entity, cur); err != nil {
			return Plan{}, err
		} else if pid != "" && kept[pid] {
			return Plan{}, undoErr("that write changed a project kept away from AI assistants")
		}
		patch := map[string]json.RawMessage{}
		if created(byEntity[k]) {
			busy, err := r.createdInUse(ctx, c, k.entity, k.id, w.TS, ops)
			if err != nil {
				return Plan{}, err
			}
			if busy {
				fields = append(fields, undoField{Entity: k.entity, EntityID: k.id, Field: "deleted_at", Status: "changed_since", Untrusted: undoValue{Current: shownValue(cur["deleted_at"])}})
			} else if _, has := opsync.Schema[k.entity]["deleted_at"]; has {
				f := undoField{Entity: k.entity, EntityID: k.id, Field: "deleted_at", Status: "trash", Untrusted: undoValue{Current: shownValue(cur["deleted_at"])}}
				if string(cur["deleted_at"]) == "" || string(cur["deleted_at"]) == "null" {
					patch["deleted_at"] = raw(stamp())
					f.Untrusted.Restore = patch["deleted_at"]
				} else {
					f.Status = "changed_since" // already in the Trash
				}
				fields = append(fields, f)
			} else {
				fields = append(fields, undoField{Entity: k.entity, EntityID: k.id, Field: "created_at", Status: "not_undoable", Untrusted: undoValue{Current: json.RawMessage("null")}})
			}
		} else {
			more, err := r.undoUpdates(ctx, c.UserID, k.entity, k.id, byEntity[k], cur, patch)
			if err != nil {
				return Plan{}, err
			}
			fields = append(fields, more...)
		}
		if len(patch) == 0 {
			continue
		}
		if err := checkPatch("", k.entity, k.id, patch); err != nil {
			return Plan{}, err
		}
		// A restored place must not be a kept-away project either (design D4).
		if pid, err := r.placeOf(ctx, c.UserID, k.entity, patch); err != nil {
			return Plan{}, err
		} else if pid != "" && kept[pid] {
			return Plan{}, undoErr("that write moved something out of a project now kept away from AI assistants")
		}
		cs = append(cs, Change{Entity: k.entity, EntityID: k.id, Patch: patch, Base: base(cur, patch)})
	}
	// Restores first, so a preview cut at MaxItems still shows every one of
	// them when it can; a longer one is refused rather than half shown.
	sort.SliceStable(fields, func(i, j int) bool { return fields[i].Status == "restore" && fields[j].Status != "restore" })
	if len(fields) > MaxItems {
		if fields[MaxItems].Status == "restore" {
			return Plan{}, toolErr("too_large", fmt.Sprintf("that write changed more than %d fields, too many to preview here; restore it from the history in the app; nothing was changed", MaxItems))
		}
		fields = fields[:MaxItems]
	}
	out := map[string]any{"tool": "undo_write", "write_id": w.String(), "fields": fields, "changed": len(cs)}
	if !confirm {
		out["preview"] = true
		if len(cs) == 0 {
			out["message"] = "Nothing to undo: every field was changed again since, or the write was already undone."
		} else {
			out["message"] = "Preview only, nothing was changed. Show it to the user and call again with confirm true if they agree."
		}
		return Plan{Result: out}, nil
	}
	out["preview"] = false
	return Plan{Result: out, Changes: cs, Count: len(cs)}, nil
}

// undoUpdates plans the fields one write updated on an entity: what goes back
// into patch, and each field's status.
func (r *Registry) undoUpdates(ctx context.Context, uid, entity, id string, ops []opsync.Op, cur map[string]json.RawMessage, patch map[string]json.RawMessage) ([]undoField, error) {
	var fields []undoField
	for _, o := range ops {
		f := undoField{Entity: entity, EntityID: id, Field: o.Field, Untrusted: undoValue{Current: shownValue(cur[o.Field])}}
		if opsync.IsDocField(entity, o.Field) || strings.HasPrefix(o.Field, opsync.AppendPrefix) {
			f.Status = "not_undoable"
			fields = append(fields, f)
			continue
		}
		prev, winner, err := r.fieldBefore(ctx, uid, o)
		if err != nil {
			return nil, err
		}
		switch {
		case !winner:
			f.Status = "changed_since"
		case opsync.IsEnvelopeOp(opsync.Op{Entity: entity, Field: o.Field, Value: prev}):
			// An earlier ciphertext written again as a new op is what devices
			// refuse as an older version (e2ee-rollback D3).
			f.Status = "not_undoable"
		default:
			f.Status = "restore"
			f.Untrusted.Restore = shownValue(prev)
			patch[o.Field] = prev
		}
		fields = append(fields, f)
	}
	return fields, nil
}

// created reports whether a write's ops on one entity created it: it set
// created_at (every create tool does; no update tool does).
func created(ops []opsync.Op) bool {
	for _, o := range ops {
		if o.Field == "created_at" {
			return true
		}
	}
	return false
}

// fieldBefore answers the value a field had before op o and whether o is still
// the field's current value (nothing wrote it again since).
func (r *Registry) fieldBefore(ctx context.Context, uid string, o opsync.Op) (json.RawMessage, bool, error) {
	all, err := r.sync.FieldOps(ctx, uid, o.Entity, o.EntityID, o.Field)
	if err != nil {
		return nil, false, err
	}
	var prev *opsync.Op
	for i := range all {
		x := &all[i]
		if x.ID == o.ID {
			continue
		}
		if opsync.Wins(x.TS, x.Device, o.TS, o.Device) {
			return nil, false, nil // written again since: the winner is newer
		}
		if prev == nil || opsync.Wins(x.TS, x.Device, prev.TS, prev.Device) {
			prev = x
		}
	}
	if prev != nil {
		return prev.Value, true, nil
	}
	if f, ok := opsync.Schema[o.Entity][o.Field]; ok {
		return json.RawMessage(f.Default), true, nil
	}
	return json.RawMessage("null"), true, nil
}

// projectOfEntity is the project an entity belongs to, for the kept-away
// check: a project itself, a task's or section's project, the task's for its
// comments, reminders and time entries, and the note's for a comment on a
// note ("" for none).
func (r *Registry) projectOfEntity(ctx context.Context, uid, entity string, e opsync.Entity) (string, error) {
	switch entity {
	case "project":
		return e.String("id"), nil
	case "task", "section", "note", "rule", "field":
		return e.String("project_id"), nil
	case "comment", "reminder", "time_entry", "attachment":
		if nid := e.String("note_id"); entity == "comment" && nid != "" {
			// A comment on a note's passage (agent-note-comments): the note's project.
			n, err := r.get(ctx, uid, "note", nid)
			if err != nil || n == nil {
				return "", err
			}
			return n.String("project_id"), nil
		}
		t, err := r.get(ctx, uid, "task", e.String("task_id"))
		if err != nil || t == nil {
			return "", err
		}
		return t.String("project_id"), nil
	}
	return "", nil
}

// placeOf is the project a restore would put an entity in: a restored
// project_id, or the project of a restored parent task or section ("" when
// the restore names none).
func (r *Registry) placeOf(ctx context.Context, uid, entity string, patch map[string]json.RawMessage) (string, error) {
	str := func(f string) string {
		var v string
		_ = json.Unmarshal(patch[f], &v)
		return v
	}
	if pid := str("project_id"); pid != "" && entity != "project" {
		return pid, nil
	}
	for f, of := range map[string]string{"parent_id": entity, "section_id": "section"} {
		id := str(f)
		if id == "" || (f == "parent_id" && entity != "task" && entity != "project") {
			continue
		}
		e, err := r.get(ctx, uid, of, id)
		if err != nil {
			return "", err
		}
		if e != nil {
			if of == "project" {
				return id, nil
			}
			return e.String("project_id"), nil
		}
	}
	return "", nil
}

// createdInUse reports whether an entity a write created was changed since by
// anyone, or (a project) holds tasks: then undo leaves it out of the Trash.
func (r *Registry) createdInUse(ctx context.Context, c Caller, entity, id string, ts int64, write []opsync.Op) (bool, error) {
	changed, err := r.sync.EntityChangedAfter(ctx, c.UserID, entity, id, ts, c.Device())
	if err != nil || changed {
		return changed, err
	}
	if entity != "project" && entity != "place" {
		return false, nil
	}
	tasks, err := r.list(ctx, c.UserID, "task", false)
	if err != nil {
		return false, err
	}
	own := map[string]bool{}
	for _, o := range write {
		own[o.Entity+"\x00"+o.EntityID] = true
	}
	for _, t := range tasks {
		if deleted(t) {
			continue
		}
		// A saved location is in use while a task outside this write links it
		// (agent-locations D6); the write's own tasks go to the Trash with it.
		if entity == "project" && t.String("project_id") == id ||
			entity == "place" && linksPlace(t, id) && !own["task\x00"+t.String("id")] {
			return true, nil
		}
	}
	return false, nil
}

// linksPlace reports a task whose location links saved location id.
func linksPlace(t opsync.Entity, id string) bool {
	var l struct {
		PlaceID string `json:"place_id"`
	}
	return json.Unmarshal(t["location"], &l) == nil && l.PlaceID == id
}
