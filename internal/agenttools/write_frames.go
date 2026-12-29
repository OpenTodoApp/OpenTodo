package agenttools

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/frames"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// ---- create_frame / update_frame / trash_frame (OpenSpec change mcp-plan-writes) ----
//
// Calendar frames (calendar-frames) written by assistants through MCP only
// (design D1), checked as the frames API checks them (D2). A planning source
// names a project, label or view the assistant can see (D3).

var frameProps = map[string]any{
	"title": map[string]any{"type": "string", "minLength": 1, "maxLength": frames.MaxTitle, "description": "The frame's name, e.g. \"Deep work\"."},
	"weekdays": map[string]any{"type": "array", "minItems": 1, "maxItems": 7, "items": map[string]any{"type": "integer", "minimum": 1, "maximum": 7},
		"description": "ISO weekdays it repeats on: 1 Monday to 7 Sunday, e.g. [1,2,3,4,5]."},
	"start":  map[string]any{"type": "string", "description": "Start, a floating wall time HH:MM (24-hour)."},
	"end":    map[string]any{"type": "string", "description": "End, HH:MM after the start on the same day."},
	"color":  map[string]any{"type": "string", "description": "Colour as #rrggbb."},
	"source": map[string]any{"type": []string{"string", "null"}, "description": "Which tasks belong in it: \"project:<id>\", \"label:<id>\" or \"view:<id>\" (see list_projects, list_views); null or \"\" for none."},
	"from_date": map[string]any{"type": []string{"string", "null"}, "format": "date",
		"description": "First day it applies (YYYY-MM-DD), or null for no start."},
	"until_date": map[string]any{"type": []string{"string", "null"}, "format": "date",
		"description": "Last day it applies (YYYY-MM-DD), or null for no end."},
}

func init() {
	register(tool{def: func(Caller) Definition {
		props := map[string]any{"client_request_id": requestIDProp, "id": chosenIDProp}
		maps.Copy(props, frameProps)
		return writeDef("create_frame", "Create a frame",
			fmt.Sprintf("Add a calendar frame: a recurring background window on the Day and Week grid, such as \"Deep work\" on weekdays from 09:00 to 11:00, optionally tied to the tasks that belong in it. It reserves no time and moves no task. Default 09:00-10:00. At most %d frames.", frames.MaxLive),
			object([]string{"title", "weekdays"}, props), false, false, []string{"title"}, true)
	}, plan: (*Registry).planCreateFrame})
	register(tool{def: func(Caller) Definition {
		props := map[string]any{"id": map[string]any{"type": "string", "description": "Frame id (frame_id in list_frames)."}}
		maps.Copy(props, frameProps)
		return writeDef("update_frame", "Update a frame",
			"Change a calendar frame's name, days, times, colour, planning source or the dates it applies between. Only the fields given change; it changes every occurrence.",
			object([]string{"id"}, props), false, true, []string{"title"}, false)
	}, plan: (*Registry).planUpdateFrame})
	register(tool{def: func(Caller) Definition {
		return writeDef("trash_frame", "Delete a frame",
			"Move a calendar frame to the Trash: all its occurrences leave the calendar. Tasks are not touched.",
			object([]string{"id"}, map[string]any{"id": map[string]any{"type": "string", "description": "Frame id (frame_id in list_frames)."}}), true, true, nil, false)
	}, plan: (*Registry).planTrashFrame})
}

// frameFieldArgs reads the frame fields given into patch, each checked alone.
func (r *Registry) frameFieldArgs(ctx context.Context, c Caller, a args, patch map[string]json.RawMessage) error {
	if v, has, err := a.contentText(c, "title", false, frames.MaxTitle); err != nil {
		return err
	} else if has {
		if v = strings.TrimSpace(v); v == "" {
			return argErr("title: must not be empty")
		}
		patch["title"] = raw(v)
	}
	if a.present("weekdays") {
		var days []int
		if json.Unmarshal(a["weekdays"], &days) != nil || len(days) == 0 {
			return argErr("weekdays: must be a list of weekdays 1 (Monday) to 7 (Sunday)")
		}
		slices.Sort(days)
		parts := make([]string, 0, len(days))
		for i, d := range days {
			if d < 1 || d > 7 || (i > 0 && days[i-1] == d) {
				return argErr("weekdays: must be distinct weekdays 1 (Monday) to 7 (Sunday)")
			}
			parts = append(parts, strconv.Itoa(d))
		}
		patch["weekdays"] = raw(strings.Join(parts, ","))
	}
	for _, f := range []string{"start", "end"} {
		if !a.present(f) {
			continue
		}
		v, err := a.str(f)
		if err != nil {
			return err
		}
		if frames.Clock(v) < 0 {
			return argErr(f + ": must be a time HH:MM between 00:00 and 23:59")
		}
		patch[f] = raw(v)
	}
	if a.present("color") {
		col, err := a.color("")
		if err != nil {
			return err
		}
		patch["color"] = col
	}
	if _, has := a["source"]; has {
		src, err := a.str("source")
		if err != nil {
			return err
		}
		if err := r.checkFrameSource(ctx, c, src); err != nil {
			return err
		}
		patch["source"] = raw(src)
	}
	for _, f := range []string{"from_date", "until_date"} {
		v, has := a[f]
		if !has {
			continue
		}
		if string(v) == "null" {
			patch[f] = nullRaw
			continue
		}
		var d string
		if json.Unmarshal(v, &d) != nil {
			return argErr(f + ": must be a date YYYY-MM-DD or null")
		}
		if t, err := time.Parse(time.DateOnly, d); err != nil || t.Format(time.DateOnly) != d {
			return argErr(f + ": must be a date YYYY-MM-DD or null")
		}
		patch[f] = raw(d)
	}
	return nil
}

// checkFrameSource accepts "" or a project, label or view the assistant can
// see (design D3): a project kept away from assistants is refused like an
// unknown one.
func (r *Registry) checkFrameSource(ctx context.Context, c Caller, src string) error {
	if src == "" {
		return nil
	}
	kind, id, ok := strings.Cut(src, ":")
	if !ok || id == "" {
		return argErr(`source: must be "project:<id>", "label:<id>", "view:<id>" or ""`)
	}
	switch kind {
	case "project", "label":
		snap, err := r.load(ctx, c.UserID)
		if err != nil {
			return err
		}
		if kind == "project" {
			if p, ok := snap.projects[id]; !ok || deleted(p) {
				return argErr("source: no such project (unknown, deleted, or not visible to you)")
			}
		} else if _, ok := snap.labels[id]; !ok {
			return argErr("source: no such label (unknown, deleted, or not visible to you)")
		}
	case "view":
		v, err := r.get(ctx, c.UserID, "view", id)
		if err != nil {
			return err
		}
		if v == nil || deleted(v) {
			return argErr("source: no such view (unknown, deleted, or not visible to you)")
		}
	default:
		return argErr(`source: must be "project:<id>", "label:<id>", "view:<id>" or ""`)
	}
	return nil
}

// checkFrameWhole checks what depends on several fields of the frame as it
// will be: the times in order and the dates in order.
func checkFrameWhole(cur opsync.Entity, patch map[string]json.RawMessage) error {
	m := merge(cur, patch)
	if !frames.TimesValid(rawStr(m, "start"), rawStr(m, "end")) {
		return argErr("end: must be after start on the same day")
	}
	from, until := opsync.StringOf(m["from_date"]), opsync.StringOf(m["until_date"])
	if from != "" && until != "" && until < from {
		return argErr("until_date: must not be before from_date")
	}
	if title := rawStr(m, "title"); !e2ee.IsCiphertext(title) && strings.TrimSpace(title) == "" {
		return argErr("title: must not be empty")
	}
	return nil
}

func (r *Registry) planCreateFrame(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	allowed := []string{"client_request_id", "id"}
	for k := range frameProps {
		allowed = append(allowed, k)
	}
	if err := a.only("", allowed...); err != nil {
		return Plan{}, err
	}
	if !a.present("title") {
		return Plan{}, argErr("title: is required")
	}
	if !a.present("weekdays") {
		return Plan{}, argErr("weekdays: is required")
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
	live, err := r.list(ctx, c.UserID, "frame", false)
	if err != nil {
		return Plan{}, err
	}
	n := 0
	for _, f := range live {
		if !deleted(f) && f.String("id") != id {
			n++
		}
	}
	if n >= frames.MaxLive {
		return Plan{}, toolErr("limit_reached", fmt.Sprintf("at most %d frames per account; delete one first. Nothing was created.", frames.MaxLive))
	}
	now := stamp()
	// The defaults of a frame created over REST (calendar-frames "Frames API").
	patch := map[string]json.RawMessage{"start": raw("09:00"), "end": raw("10:00"), "color": raw("#64748b"), "source": raw(""),
		"from_date": nullRaw, "until_date": nullRaw, "position": raw(now), "created_at": raw(now), "deleted_at": nullRaw}
	if err := r.frameFieldArgs(ctx, c, a, patch); err != nil {
		return Plan{}, err
	}
	if err := checkFrameWhole(nil, patch); err != nil {
		return Plan{}, err
	}
	if err := checkPatch("", "frame", id, patch); err != nil {
		return Plan{}, err
	}
	cs := ChangeSet{{Entity: "frame", EntityID: id, Create: true, Patch: patch, opSeed: seed}}
	if err := r.claimIDs(ctx, c, cs, chosen); err != nil {
		return Plan{}, err
	}
	return Plan{Result: result("create_frame", []map[string]any{{"id": id, "status": "created"}}, 1), Changes: cs, Count: 1}, nil
}

func (r *Registry) planUpdateFrame(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	allowed := []string{"id"}
	for k := range frameProps {
		allowed = append(allowed, k)
	}
	if err := a.only("", allowed...); err != nil {
		return Plan{}, err
	}
	id, cur, err := r.liveEntity(ctx, c, "frame", a)
	if err != nil {
		return Plan{}, err
	}
	patch := map[string]json.RawMessage{}
	if err := r.frameFieldArgs(ctx, c, a, patch); err != nil {
		return Plan{}, err
	}
	if len(patch) == 0 {
		return Plan{}, argErr("nothing to change: give title, weekdays, start, end, color, source, from_date or until_date")
	}
	if err := checkFrameWhole(cur, patch); err != nil {
		return Plan{}, err
	}
	return r.planFieldUpdate(cur, "update_frame", "frame", id, patch)
}

func (r *Registry) planTrashFrame(ctx context.Context, c Caller, a args, _ ChangeSet) (Plan, error) {
	return r.planTrash(ctx, c, a, "trash_frame", "frame")
}
