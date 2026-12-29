package agenttools

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/sector"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// ---- create_objective / update_objective / trash_objective (OpenSpec change mcp-plan-writes) ----
//
// Objectives (plan-objectives) written by assistants through MCP only (design
// D1): one per call, checked as REST checks them, with the open limit also on
// a reopen (D2). They work whatever the objectives switch says (D5).

// MaxOpenObjectives is the most open objectives one period holds (plan-objectives
// "Few objectives per period"; REST has the same number).
const MaxOpenObjectives = 5

const objectivePeriodHelp = "A quarter YYYY-Qn (2026-Q1) or an ISO week YYYY-Www (2026-W05, weeks from Monday); months are not objective periods."

func init() {
	register(tool{def: func(Caller) Definition {
		return writeDef("create_objective", "Create an objective",
			fmt.Sprintf("Pin one objective to a quarter or an ISO week: one short line the user plans by. A period holds at most %d open objectives; a sixth is refused with too_many_objectives.", MaxOpenObjectives),
			object([]string{"title", "period"}, map[string]any{
				"title":             map[string]any{"type": "string", "minLength": 1, "maxLength": 140, "description": "The objective, one line of at most 140 characters."},
				"period":            map[string]any{"type": "string", "description": objectivePeriodHelp},
				"position":          map[string]any{"type": "number", "description": "Order within its period; default after the others."},
				"client_request_id": requestIDProp,
				"id":                chosenIDProp,
			}), false, false, []string{"title"}, true)
	}, plan: (*Registry).planCreateObjective})
	register(tool{def: func(Caller) Definition {
		return writeDef("update_objective", "Update an objective",
			"Rename an objective, move it to another period, reorder it, or mark it done (done true) or open again (done false). Only the fields given change. Moving or reopening into a period that already holds five open objectives is refused with too_many_objectives.",
			object([]string{"id"}, map[string]any{
				"id":       map[string]any{"type": "string", "description": "Objective id (see list_objectives)."},
				"title":    map[string]any{"type": "string", "minLength": 1, "maxLength": 140, "description": "New title, one line."},
				"period":   map[string]any{"type": "string", "description": objectivePeriodHelp},
				"position": map[string]any{"type": "number", "description": "Order within its period."},
				"done":     map[string]any{"type": "boolean", "description": "true marks it done, false open again."},
			}), false, true, []string{"title"}, false)
	}, plan: (*Registry).planUpdateObjective})
	register(tool{def: func(Caller) Definition {
		return writeDef("trash_objective", "Delete an objective",
			"Move an objective to the Trash, for one the user dropped. To mark it achieved use update_objective with done true instead.",
			object([]string{"id"}, map[string]any{
				"id": map[string]any{"type": "string", "description": "Objective id (see list_objectives)."},
			}), true, true, nil, false)
	}, plan: (*Registry).planTrashObjective})
}

// objectivePeriodArg reads a period argument: a quarter or an ISO week.
func (a args) objectivePeriodArg(required bool) (string, bool, error) {
	if !a.present("period") {
		if required {
			return "", false, argErr("period: is required (" + objectivePeriodHelp + ")")
		}
		return "", false, nil
	}
	v, err := a.str("period")
	if err != nil {
		return "", false, err
	}
	if p, ok := sector.Parse(v); !ok || p.Kind == sector.Month {
		return "", false, argErr("period: must be a quarter YYYY-Qn or an ISO week YYYY-Www")
	}
	return v, true, nil
}

// objectiveTitleArg reads a title: one line (ciphertext from an encrypted
// account's machine is taken as given; the op schema bounds it).
func (a args) objectiveTitleArg(c Caller, required bool) (string, bool, error) {
	v, has, err := a.contentText(c, "title", required, 140)
	if err != nil || !has {
		return v, has, err
	}
	v = strings.TrimSpace(v)
	if v == "" {
		return "", false, argErr("title: must not be empty")
	}
	if strings.ContainsAny(v, "\r\n") {
		return "", false, argErr("title: must be one line")
	}
	return v, true, nil
}

// openObjectivesIn counts the live open objectives of period other than id.
func (r *Registry) openObjectivesIn(ctx context.Context, userID, period, id string) (int, error) {
	rows, err := r.list(ctx, userID, "objective", false)
	if err != nil {
		return 0, err
	}
	n := 0
	for _, e := range rows {
		if e.String("id") != id && !deleted(e) && e.String("period") == period && e.Number("done_at") == 0 {
			n++
		}
	}
	return n, nil
}

func tooManyObjectives(period string) *ToolError {
	return &ToolError{Code: "too_many_objectives",
		Message: fmt.Sprintf("%s already has %d open objectives; finish or drop one first. Nothing was changed.", period, MaxOpenObjectives),
		Data:    map[string]any{"period": period}}
}

func (r *Registry) planCreateObjective(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "title", "period", "position", "client_request_id", "id"); err != nil {
		return Plan{}, err
	}
	title, _, err := a.objectiveTitleArg(c, true)
	if err != nil {
		return Plan{}, err
	}
	period, _, err := a.objectivePeriodArg(true)
	if err != nil {
		return Plan{}, err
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
	if n, err := r.openObjectivesIn(ctx, c.UserID, period, id); err != nil {
		return Plan{}, err
	} else if n >= MaxOpenObjectives {
		return Plan{}, tooManyObjectives(period)
	}
	now := stamp()
	patch := map[string]json.RawMessage{"title": raw(title), "period": raw(period), "position": raw(now), "done_at": raw(0),
		"created_at": raw(now), "deleted_at": nullRaw}
	if pos, has, err := a.position(""); err != nil {
		return Plan{}, err
	} else if has {
		patch["position"] = pos
	}
	if err := checkPatch("", "objective", id, patch); err != nil {
		return Plan{}, err
	}
	cs := ChangeSet{{Entity: "objective", EntityID: id, Create: true, Patch: patch, opSeed: seed}}
	if err := r.claimIDs(ctx, c, cs, chosen); err != nil {
		return Plan{}, err
	}
	return Plan{Result: result("create_objective", []map[string]any{{"id": id, "status": "created"}}, 1), Changes: cs, Count: 1}, nil
}

// liveEntity reads one of the caller's live entities or not_found.
func (r *Registry) liveEntity(ctx context.Context, c Caller, entity string, a args) (string, opsync.Entity, error) {
	id, err := a.str("id")
	if err != nil {
		return "", nil, err
	}
	if id == "" {
		return "", nil, argErr("id: the " + entity + " id is required")
	}
	cur, err := r.get(ctx, c.UserID, entity, id)
	if err != nil {
		return "", nil, err
	}
	if cur == nil || deleted(cur) {
		return "", nil, notFound(entity, []string{id})
	}
	return id, cur, nil
}

func (r *Registry) planUpdateObjective(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	if err := a.only("", "id", "title", "period", "position", "done"); err != nil {
		return Plan{}, err
	}
	id, cur, err := r.liveEntity(ctx, c, "objective", a)
	if err != nil {
		return Plan{}, err
	}
	patch := map[string]json.RawMessage{}
	if v, has, err := a.objectiveTitleArg(c, false); err != nil {
		return Plan{}, err
	} else if has {
		patch["title"] = raw(v)
	}
	period, moves, err := a.objectivePeriodArg(false)
	if err != nil {
		return Plan{}, err
	}
	if moves {
		patch["period"] = raw(period)
	} else {
		period = cur.String("period")
	}
	if pos, has, err := a.position(""); err != nil {
		return Plan{}, err
	} else if has {
		patch["position"] = pos
	}
	wasDone := cur.Number("done_at") != 0
	done := wasDone
	if a.present("done") {
		if done, err = a.boolean("done"); err != nil {
			return Plan{}, err
		}
		if done != wasDone {
			if done {
				patch["done_at"] = raw(stamp())
			} else {
				patch["done_at"] = raw(0)
			}
		}
	}
	if len(patch) == 0 && !a.present("done") {
		return Plan{}, argErr("nothing to change: give title, period, position or done")
	}
	// The open limit (design D2): an open objective arriving in a period by a
	// move or a reopen counts like a new one.
	if !done && (wasDone || period != cur.String("period")) {
		if n, err := r.openObjectivesIn(ctx, c.UserID, period, id); err != nil {
			return Plan{}, err
		} else if n >= MaxOpenObjectives {
			return Plan{}, tooManyObjectives(period)
		}
	}
	return r.planFieldUpdate(cur, "update_objective", "objective", id, patch)
}

// planFieldUpdate drops unchanged fields and plans the rest as one change.
func (r *Registry) planFieldUpdate(cur opsync.Entity, tool, entity, id string, patch map[string]json.RawMessage) (Plan, error) {
	if err := checkPatch("", entity, id, patch); err != nil {
		return Plan{}, err
	}
	for f, v := range patch {
		if opsync.SameJSON(cur[f], v) {
			delete(patch, f)
		}
	}
	if len(patch) == 0 {
		return Plan{Result: result(tool, []map[string]any{{"id": id, "status": "unchanged"}}, 0)}, nil
	}
	cs := ChangeSet{{Entity: entity, EntityID: id, Patch: patch, Base: base(cur, patch)}}
	return Plan{Result: result(tool, []map[string]any{{"id": id, "status": "updated"}}, 1), Changes: cs, Count: 1}, nil
}

// planTrash tombstones one live entity of the caller.
func (r *Registry) planTrash(ctx context.Context, c Caller, a args, tool, entity string) (Plan, error) {
	if err := a.only("", "id"); err != nil {
		return Plan{}, err
	}
	id, cur, err := r.liveEntity(ctx, c, entity, a)
	if err != nil {
		return Plan{}, err
	}
	patch := map[string]json.RawMessage{"deleted_at": raw(stamp())}
	cs := ChangeSet{{Entity: entity, EntityID: id, Patch: patch, Base: base(cur, patch)}}
	return Plan{Result: result(tool, []map[string]any{{"id": id, "status": "trashed"}}, 1), Changes: cs, Count: 1}, nil
}

func (r *Registry) planTrashObjective(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	return r.planTrash(ctx, c, a, "trash_objective", "objective")
}
