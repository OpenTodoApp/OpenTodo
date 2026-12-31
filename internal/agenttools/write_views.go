package agenttools

import (
	"context"
	"encoding/json"
	"maps"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/filter"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/viewopts"
)

// ---- list_views / create_view / update_view (OpenSpec change mcp-views) ----
//
// Saved views (custom-views) for assistants (#3283): read the user's views,
// make a list view from a query and change one. A view is the user's own
// entity, written through the op log like any write tool. Dashboards, on-drop
// rules and deletion stay in the app (design D1): a rule writes on every drop,
// and removing a view is the user's call.

// viewQueryHelp describes the filter grammar in a few words.
const viewQueryHelp = "A query in OpenTodo's filter grammar, as typed in the app's Filter view, e.g. \"p1 & @work\", \"due <= next week & !#Errands\", \"assigned to: me & overdue\"."

var viewOptionProps = map[string]any{
	"pinned":         map[string]any{"type": "boolean", "description": "Show the view in the sidebar."},
	"group_by":       map[string]any{"type": "string", "enum": viewopts.GroupBy, "description": "How the view groups its tasks."},
	"sort_by":        map[string]any{"type": "string", "enum": viewopts.SortBy, "description": "How the view orders its tasks."},
	"sort_dir":       map[string]any{"type": "string", "enum": viewopts.SortDir, "description": "Ascending or descending order."},
	"layout":         map[string]any{"type": "string", "enum": viewopts.Layouts, "description": "A list, or a board with a column per group."},
	"show_completed": map[string]any{"type": "boolean", "description": "Also list completed matches."},
	"color":          map[string]any{"type": "string", "description": "Colour as #rrggbb."},
	"icon":           iconProp,
}

func init() {
	register(tool{def: func(Caller) Definition {
		props := map[string]any{
			"name":              map[string]any{"type": "string", "minLength": 1, "maxLength": 100, "description": "The view's name."},
			"query":             map[string]any{"type": "string", "minLength": 1, "maxLength": 2000, "description": viewQueryHelp},
			"workspace_id":      workspaceIDProp,
			"client_request_id": requestIDProp,
			"id":                chosenIDProp,
		}
		maps.Copy(props, viewOptionProps)
		return writeDef("create_view", "Create a saved view",
			"Save a view: a named query the user opens from the sidebar or the palette, listed or shown as a board. A query that does not parse is refused with the reason.",
			object([]string{"name", "query"}, props), false, false, []string{"name", "query"}, true)
	}, plan: (*Registry).planCreateView})
	register(tool{def: func(Caller) Definition {
		props := map[string]any{
			"id":    map[string]any{"type": "string", "description": "View id (see list_views)."},
			"name":  map[string]any{"type": "string", "minLength": 1, "maxLength": 100, "description": "New name."},
			"query": map[string]any{"type": "string", "minLength": 1, "maxLength": 2000, "description": viewQueryHelp},
		}
		maps.Copy(props, viewOptionProps)
		return writeDef("update_view", "Update a saved view",
			"Rename a saved view, change its query or its options. Only the fields given change. Dashboards are changed in the app.",
			object([]string{"id"}, props), false, true, []string{"name", "query"}, false)
	}, plan: (*Registry).planUpdateView})
}

// viewOptions reads the option arguments into patch, checked like REST.
func (a args) viewOptions(patch map[string]json.RawMessage) error {
	enums := map[string][]string{"group_by": viewopts.GroupBy, "sort_dir": viewopts.SortDir, "layout": viewopts.Layouts}
	for f, allowed := range enums {
		v, err := a.str(f)
		if err != nil {
			return err
		}
		if !a.present(f) {
			continue
		}
		if !slices.Contains(allowed, v) {
			return argErr(f + ": must be one of " + strings.Join(allowed, ", "))
		}
		patch[f] = raw(v)
	}
	if a.present("sort_by") {
		v, err := a.str("sort_by")
		if err != nil {
			return err
		}
		if !slices.Contains(viewopts.SortBy, v) {
			return argErr("sort_by: must be one of " + strings.Join(viewopts.SortBy, ", "))
		}
		patch["sort_by"] = raw(v)
	}
	for _, f := range []string{"pinned", "show_completed"} {
		if a.present(f) {
			v, err := a.boolean(f)
			if err != nil {
				return err
			}
			patch[f] = raw(v)
		}
	}
	if a.present("color") {
		col, err := a.color("")
		if err != nil {
			return err
		}
		patch["color"] = col
	}
	if v, has, err := a.icon(""); err != nil {
		return err
	} else if has {
		patch["icon"] = v
	}
	return nil
}

// viewQuery reads a query: plain text must parse (ciphertext from an encrypted
// account's own machine cannot be read and is stored as given).
func (a args) viewQuery(c Caller, required bool) (string, bool, error) {
	q, has, err := a.contentText(c, "query", required, 2000)
	if err != nil || !has {
		return q, has, err
	}
	q = strings.TrimSpace(q)
	if q == "" {
		return "", false, argErr("query: must not be empty")
	}
	if !e2ee.IsCiphertext(q) {
		if err := filter.Parse(q); err != nil {
			return "", false, argErr("query: " + err.Error())
		}
	}
	return q, true, nil
}

func (r *Registry) planCreateView(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "name", "query", "workspace_id", "client_request_id", "id", "pinned", "group_by", "sort_by", "sort_dir", "layout", "show_completed", "color", "icon"); err != nil {
		return Plan{}, err
	}
	name, _, err := a.contentText(c, "name", true, 100)
	if err != nil {
		return Plan{}, err
	}
	if name = strings.TrimSpace(name); name == "" {
		return Plan{}, argErr("name: must not be empty")
	}
	query, _, err := a.viewQuery(c, true)
	if err != nil {
		return Plan{}, err
	}
	seed, err := a.requestID(c)
	if err != nil {
		return Plan{}, err
	}
	snap, err := r.loadFor(ctx, c, overlay)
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
	// The defaults of a view created over REST (custom-views "Views API").
	patch := map[string]json.RawMessage{"name": raw(name), "query": raw(query), "kind": raw("list"), "group_by": raw("project"),
		"sort_by": raw("due"), "sort_dir": raw("asc"), "pinned": raw(false), "color": raw("#64748b"), "panels": raw([]string{}),
		"position": raw(now), "created_at": raw(now), "deleted_at": nullRaw}
	if err := a.viewOptions(patch); err != nil {
		return Plan{}, err
	}
	if wsValue, hasWS, err := snap.workspaceValue(a); err != nil {
		return Plan{}, err
	} else if hasWS {
		patch["workspace_id"] = wsValue
	}
	if err := checkPatch("", "view", id, patch); err != nil {
		return Plan{}, err
	}
	cs := ChangeSet{{Entity: "view", EntityID: id, Create: true, Patch: patch, opSeed: seed}}
	if err := r.claimIDs(ctx, c, cs, chosen); err != nil {
		return Plan{}, err
	}
	return Plan{Result: result("create_view", []map[string]any{{"id": id, "status": "created"}}, 1), Changes: cs, Count: 1}, nil
}

func (r *Registry) planUpdateView(ctx context.Context, c Caller, a args, overlay ChangeSet) (Plan, error) {
	if err := a.only("", "id", "name", "query", "pinned", "group_by", "sort_by", "sort_dir", "layout", "show_completed", "color", "icon"); err != nil {
		return Plan{}, err
	}
	id, err := a.str("id")
	if err != nil || id == "" {
		return Plan{}, argErr("id: the view id is required")
	}
	cur, err := r.get(ctx, c.UserID, "view", id)
	if err != nil {
		return Plan{}, err
	}
	if cur == nil || deleted(cur) {
		return Plan{}, notFound("view", []string{id})
	}
	if k := cur.String("kind"); k != "" && k != "list" {
		return Plan{}, toolErr("invalid", "this view is a dashboard: dashboards are changed in the app; nothing was changed")
	}
	patch := map[string]json.RawMessage{}
	if v, has, err := a.contentText(c, "name", false, 100); err != nil {
		return Plan{}, err
	} else if has {
		if v = strings.TrimSpace(v); v == "" {
			return Plan{}, argErr("name: must not be empty")
		}
		patch["name"] = raw(v)
	}
	if q, has, err := a.viewQuery(c, false); err != nil {
		return Plan{}, err
	} else if has {
		patch["query"] = raw(q)
	}
	if err := a.viewOptions(patch); err != nil {
		return Plan{}, err
	}
	if len(patch) == 0 {
		return Plan{}, argErr("nothing to change: give name, query or an option")
	}
	if err := checkPatch("", "view", id, patch); err != nil {
		return Plan{}, err
	}
	for f, v := range patch {
		if opsync.SameJSON(cur[f], v) {
			delete(patch, f)
		}
	}
	if len(patch) == 0 {
		return Plan{Result: result("update_view", []map[string]any{{"id": id, "status": "unchanged"}}, 0)}, nil
	}
	cs := ChangeSet{{Entity: "view", EntityID: id, Patch: patch, Base: base(cur, patch)}}
	return Plan{Result: result("update_view", []map[string]any{{"id": id, "status": "updated"}}, 1), Changes: cs, Count: 1}, nil
}
