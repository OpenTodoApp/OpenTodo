package agenttools

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/frames"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// ---- create_slot / update_slot / trash_slot (OpenSpec change mcp-plan-writes) ----
//
// Calendar slots (calendar-slots) written by assistants through MCP only
// (design D1), checked as the slots API checks them (D2). Listing a task dates
// it to the slot's day and takes it out of that day's other slots, and a slot
// moved to another day takes its shown tasks along, as the app does (D4);
// ids of tasks the assistant cannot see are kept (D3).

// Slot lengths a client may set (calendar-slots D1; REST has the same).
const (
	slotMinMinutes = 15
	slotMaxMinutes = 480
	slotStep       = 15
	maxSlotTitle   = 200
)

var slotProps = map[string]any{
	"title":   map[string]any{"type": "string", "maxLength": maxSlotTitle, "description": "Optional name of the block, e.g. \"Admin\"."},
	"date":    map[string]any{"type": "string", "format": "date", "description": "The day it is on (YYYY-MM-DD)."},
	"start":   map[string]any{"type": "string", "description": "Start, a floating wall time HH:MM (24-hour). Default 09:00."},
	"minutes": map[string]any{"type": "integer", "minimum": slotMinMinutes, "maximum": slotMaxMinutes, "description": fmt.Sprintf("Length in minutes, %d to %d in steps of %d. Default 30.", slotMinMinutes, slotMaxMinutes, slotStep)},
	"task_ids": map[string]any{"type": "array", "maxItems": opsync.MaxSlotTasks, "items": map[string]any{"type": "string"},
		"description": fmt.Sprintf("The tasks it holds, in order, at most %d (see list_tasks). Each is given the slot's day without a time and taken out of that day's other slots. On update the list replaces the one it had.", opsync.MaxSlotTasks)},
	"color": map[string]any{"type": "string", "description": "Colour as #rrggbb."},
}

func init() {
	register(tool{def: func(Caller) Definition {
		props := map[string]any{"client_request_id": requestIDProp, "id": chosenIDProp}
		maps.Copy(props, slotProps)
		return writeDef("create_slot", "Create a slot",
			"Add a slot: one calendar block on one day holding several small tasks as a checklist, such as \"Admin\" on Wednesday from 14:00 for an hour. Listed tasks become due that day without a time and leave that day's other slots, all in one write.",
			object([]string{"date"}, props), false, false, []string{"title"}, false)
	}, plan: (*Registry).planCreateSlot})
	register(tool{def: func(Caller) Definition {
		props := map[string]any{"id": map[string]any{"type": "string", "description": "Slot id (see list_slots)."}}
		maps.Copy(props, slotProps)
		return writeDef("update_slot", "Update a slot",
			"Rename a slot, move it to another day or time, change its length or colour, or replace the tasks it holds. Only the fields given change. A slot moved to another day takes its tasks along (those you may date); newly listed tasks are dated to its day.",
			object([]string{"id"}, props), false, true, []string{"title"}, false)
	}, plan: (*Registry).planUpdateSlot})
	register(tool{def: func(Caller) Definition {
		return writeDef("trash_slot", "Delete a slot",
			"Move a slot to the Trash. Its tasks stay due on its day.",
			object([]string{"id"}, map[string]any{"id": map[string]any{"type": "string", "description": "Slot id (see list_slots)."}}), true, true, nil, false)
	}, plan: (*Registry).planTrashSlot})
}

// slotFieldArgs reads the slot's own fields given into patch.
func slotFieldArgs(c Caller, a args, patch map[string]json.RawMessage) error {
	if v, has, err := a.contentText(c, "title", false, maxSlotTitle); err != nil {
		return err
	} else if has {
		patch["title"] = raw(strings.TrimSpace(v))
	}
	if a.present("date") {
		d, err := a.str("date")
		if err != nil {
			return err
		}
		if t, err := time.Parse(time.DateOnly, d); err != nil || t.Format(time.DateOnly) != d {
			return argErr("date: must be a date YYYY-MM-DD")
		}
		patch["date"] = raw(d)
	}
	if a.present("start") {
		v, err := a.str("start")
		if err != nil {
			return err
		}
		if frames.Clock(v) < 0 {
			return argErr("start: must be a time HH:MM between 00:00 and 23:59")
		}
		patch["start"] = raw(v)
	}
	if n, has, err := a.integer("minutes"); err != nil {
		return err
	} else if has {
		if n < slotMinMinutes || n > slotMaxMinutes || n%slotStep != 0 {
			return argErr(fmt.Sprintf("minutes: must be %d to %d in steps of %d", slotMinMinutes, slotMaxMinutes, slotStep))
		}
		patch["minutes"] = raw(n)
	}
	if a.present("color") {
		col, err := a.color("")
		if err != nil {
			return err
		}
		patch["color"] = col
	}
	return nil
}

// slotTaskIDs reads task_ids: distinct ids, at most MaxSlotTasks.
func (a args) slotTaskIDs() ([]string, bool, error) {
	if _, has := a["task_ids"]; !has {
		return nil, false, nil
	}
	var list []string
	if json.Unmarshal(a["task_ids"], &list) != nil || list == nil {
		return nil, false, argErr("task_ids: must be an array of task ids")
	}
	if len(list) > opsync.MaxSlotTasks {
		return nil, false, argErr(fmt.Sprintf("task_ids: a slot holds at most %d tasks", opsync.MaxSlotTasks))
	}
	seen := map[string]bool{}
	out := make([]string, 0, len(list))
	for _, id := range list {
		id = strings.TrimSpace(id)
		if !opsync.ValidEntityID(id) || seen[id] {
			return nil, false, argErr(fmt.Sprintf("task_ids: %q is not a task id or is listed twice", id))
		}
		seen[id] = true
		out = append(out, id)
	}
	return out, true, nil
}

// planSlotWrite plans a slot's create or update (cur nil on create) with the
// task dates and the other slots it changes (design D4).
func (r *Registry) planSlotWrite(ctx context.Context, c Caller, a args, overlay ChangeSet, tool, id string, cur opsync.Entity, slot Change) (Plan, error) {
	given, hasList, err := a.slotTaskIDs()
	if err != nil {
		return Plan{}, err
	}
	snap, err := r.loadFor(ctx, c, overlay)
	if err != nil {
		return Plan{}, err
	}
	var prev []string
	_ = json.Unmarshal(cur["task_ids"], &prev)
	prevDate := cur.String("date")
	date := opsync.StringOf(merge(cur, slot.Patch)["date"])
	if date == "" {
		return Plan{}, argErr("date: is required")
	}
	final := prev
	newly := map[string]bool{}
	if hasList {
		if _, err := snap.lookupTasks(given); err != nil {
			return Plan{}, err
		}
		final = slices.Clone(given)
		// Ids the assistant cannot see stay where they were (design D3).
		for _, tid := range prev {
			if snap.task(tid) == nil && !slices.Contains(final, tid) {
				final = append(final, tid)
			}
		}
		if len(final) > opsync.MaxSlotTasks {
			return Plan{}, argErr(fmt.Sprintf("task_ids: a slot holds at most %d tasks (it also keeps %d you cannot see)", opsync.MaxSlotTasks, len(final)-len(given)))
		}
		for _, tid := range given {
			if !slices.Contains(prev, tid) {
				newly[tid] = true
			}
		}
		slot.Patch["task_ids"] = raw(final)
	}
	moved := cur != nil && prevDate != date
	cs := ChangeSet{}
	dated := []string{}
	var refused []map[string]any
	for _, tid := range final {
		t := snap.task(tid)
		if t == nil {
			continue
		}
		d := taskDue(t)
		already := d != nil && d.Date == date && d.Time == nil
		mayDate := opsync.CanWrite(snap.role(t.String("project_id")), "task", "due")
		switch {
		case newly[tid]:
			if !already && !mayDate {
				refused = append(refused, map[string]any{"id": tid, "reason": "forbidden", "role": snap.role(t.String("project_id"))})
				continue
			}
		case moved:
			// A shown task follows its slot when the caller may date it.
			if (d != nil && d.Date != prevDate) || !mayDate {
				continue
			}
		default:
			continue
		}
		dated = append(dated, tid)
		if already {
			continue
		}
		patch := map[string]json.RawMessage{"due": raw(due{Date: date})}
		if err := checkPatch("", "task", tid, patch); err != nil {
			return Plan{}, err
		}
		cs = append(cs, Change{Entity: "task", EntityID: tid, Patch: patch, Base: base(t, patch)})
	}
	if len(refused) > 0 {
		return Plan{}, &ToolError{Code: "forbidden", Message: "you can't change the date of a listed task (your role in its shared project does not allow it); nothing was changed",
			Data: map[string]any{"items": refused}}
	}
	if err := checkPatch("", "slot", id, slot.Patch); err != nil {
		return Plan{}, err
	}
	// Dated tasks leave the day's other slots.
	if len(dated) > 0 {
		others, err := r.list(ctx, c.UserID, "slot", false)
		if err != nil {
			return Plan{}, err
		}
		for _, o := range others {
			oid := o.String("id")
			if oid == id || deleted(o) || o.String("date") != date {
				continue
			}
			var theirs []string
			_ = json.Unmarshal(o["task_ids"], &theirs)
			kept := slices.DeleteFunc(slices.Clone(theirs), func(t string) bool { return slices.Contains(dated, t) })
			if len(kept) != len(theirs) {
				p := map[string]json.RawMessage{"task_ids": raw(kept)}
				cs = append(cs, Change{Entity: "slot", EntityID: oid, Patch: p, Base: base(o, p)})
			}
		}
	}
	if !slot.Create {
		for f, v := range slot.Patch {
			if opsync.SameJSON(cur[f], v) {
				delete(slot.Patch, f)
			}
		}
		if len(slot.Patch) == 0 && len(cs) == 0 {
			return Plan{Result: result(tool, []map[string]any{{"id": id, "status": "unchanged"}}, 0)}, nil
		}
		if len(slot.Patch) > 0 {
			slot.Base = base(cur, slot.Patch)
		}
	}
	all := ChangeSet{}
	if len(slot.Patch) > 0 {
		all = append(all, slot)
	}
	all = append(all, cs...)
	status := "updated"
	if slot.Create {
		status = "created"
	}
	return Plan{Result: result(tool, []map[string]any{{"id": id, "status": status, "tasks_dated": len(dated)}}, len(all)), Changes: all, Count: len(all)}, nil
}

func (r *Registry) planCreateSlot(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	allowed := []string{"client_request_id", "id"}
	for k := range slotProps {
		allowed = append(allowed, k)
	}
	if err := a.only("", allowed...); err != nil {
		return Plan{}, err
	}
	if !a.present("date") {
		return Plan{}, argErr("date: is required")
	}
	seed, err := a.requestID(c)
	if err != nil {
		return Plan{}, err
	}
	id, err := a.chosenID("")
	if err != nil {
		return Plan{}, err
	}
	chosen := map[string]bool{id: id != ""}
	if id == "" {
		id = entityID(seed, 0)
	}
	now := stamp()
	// The defaults of a slot created over REST (calendar-slots "Slots API").
	patch := map[string]json.RawMessage{"title": raw(""), "start": raw("09:00"), "minutes": raw(30), "task_ids": raw([]string{}),
		"color": raw("#64748b"), "created_at": raw(now), "deleted_at": nullRaw}
	if err := slotFieldArgs(c, a, patch); err != nil {
		return Plan{}, err
	}
	slot := Change{Entity: "slot", EntityID: id, Create: true, Patch: patch, opSeed: seed}
	p, err := r.planSlotWrite(ctx, c, a, overlay, "create_slot", id, nil, slot)
	if err != nil {
		return Plan{}, err
	}
	if err := r.claimIDs(ctx, c, p.Changes[:1], chosen); err != nil {
		return Plan{}, err
	}
	return p, nil
}

func (r *Registry) planUpdateSlot(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	allowed := []string{"id"}
	for k := range slotProps {
		allowed = append(allowed, k)
	}
	if err := a.only("", allowed...); err != nil {
		return Plan{}, err
	}
	id, cur, err := r.liveEntity(ctx, c, "slot", a)
	if err != nil {
		return Plan{}, err
	}
	patch := map[string]json.RawMessage{}
	if err := slotFieldArgs(c, a, patch); err != nil {
		return Plan{}, err
	}
	if _, has := a["task_ids"]; len(patch) == 0 && !has {
		return Plan{}, argErr("nothing to change: give title, date, start, minutes, color or task_ids")
	}
	return r.planSlotWrite(ctx, c, a, overlay, "update_slot", id, cur, Change{Entity: "slot", EntityID: id, Patch: patch})
}

func (r *Registry) planTrashSlot(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	return r.planTrash(ctx, c, a, "trash_slot", "slot")
}
