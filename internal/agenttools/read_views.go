package agenttools

import (
	"context"
	"encoding/json"
	"slices"
	"strings"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// ---- list_views (OpenSpec change mcp-views) ----

func init() {
	register(tool{
		def: readDef("list_views", "List saved views",
			"List the user's saved views (saved filters and boards) with their queries and options. The query uses the same grammar as create_view.",
			object(nil, map[string]any{
				"workspace": workspaceProp,
			})),
		read: (*Registry).listViews,
	})
}

type viewText struct {
	Name  string `json:"name"`
	Query string `json:"query"`
}

type viewOut struct {
	ID            string   `json:"id"`
	Untrusted     viewText `json:"untrusted_text"`
	Kind          string   `json:"kind"`
	WorkspaceID   *string  `json:"workspace_id"`
	Pinned        bool     `json:"pinned"`
	GroupBy       string   `json:"group_by"`
	SortBy        string   `json:"sort_by"`
	SortDir       string   `json:"sort_dir"`
	Layout        string   `json:"layout"`
	ShowCompleted bool     `json:"show_completed"`
	Color         string   `json:"color"`
	Panels        []string `json:"panels,omitempty"`
}

func viewRow(v opsync.Entity) viewOut {
	or := func(s, def string) string {
		if s == "" {
			return def
		}
		return s
	}
	out := viewOut{ID: v.String("id"), Untrusted: viewText{Name: str(v, "name"), Query: str(v, "query")},
		Kind: or(v.String("kind"), "list"), WorkspaceID: nullableStr(v.String("workspace_id")), Pinned: v.Bool("pinned"),
		GroupBy: or(v.String("group_by"), "project"), SortBy: or(v.String("sort_by"), "due"), SortDir: or(v.String("sort_dir"), "asc"),
		Layout: or(v.String("layout"), "list"), ShowCompleted: v.Bool("show_completed"), Color: v.String("color")}
	if out.Kind == "dashboard" {
		_ = json.Unmarshal(v["panels"], &out.Panels)
	}
	return out
}

func (r *Registry) listViews(ctx context.Context, userID string, a args) (map[string]any, error) {
	if err := a.only("", "workspace"); err != nil {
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
	rows, err := r.list(ctx, userID, "view", false)
	if err != nil {
		return nil, err
	}
	slices.SortStableFunc(rows, func(x, y opsync.Entity) int {
		if d := x.Number("position") - y.Number("position"); d != 0 {
			if d < 0 {
				return -1
			}
			return 1
		}
		return strings.Compare(x.String("id"), y.String("id"))
	})
	out := []viewOut{}
	for _, v := range rows {
		if deleted(v) || (ws != "" && snap.valueWorkspace(v["workspace_id"]) != ws) {
			continue
		}
		if len(out) == MaxItems {
			break
		}
		out = append(out, viewRow(v))
	}
	return map[string]any{"views": out, "server_time": r.serverTime()}, nil
}
