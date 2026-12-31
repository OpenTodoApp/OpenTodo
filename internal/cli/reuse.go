package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
)

// Reusable lists (OpenSpec reusable-lists, design D6): `ot add` asks the server
// to reopen an item already in a reusable list instead of adding a second one,
// and `ot project edit` turns the mode and its aisles on and off.

// markReuse sets reuse on a create body whose project is a reusable list,
// unless off (--new, --done) or the task is a subtask.
func markReuse(ctx context.Context, c *client, body map[string]any, off bool) error {
	pid, _ := body["project_id"].(string)
	if off || pid == "" || body["parent_id"] != nil {
		return nil
	}
	var p project
	if err := c.getJSON(ctx, "/projects/"+pid, &p); err != nil {
		return err
	}
	if p.Reusable {
		body["reuse"] = true
	}
	return nil
}

// reportReused says on stderr when the add reopened an item or found it open.
func (a *App) reportReused(raw json.RawMessage) {
	var r struct {
		Reused string `json:"reused"`
	}
	_ = json.Unmarshal(raw, &r)
	switch r.Reused {
	case "reopened":
		fmt.Fprintln(a.Stderr, "reopened: the item was ticked off and is back on the list (--new adds another)")
	case "open":
		fmt.Fprintln(a.Stderr, "already on the list: nothing was added (--new adds another)")
	}
}

// projectEdit changes a project's parent (cli-project-parent), its reusable-list mode and
// whether Anytime shows it (keep-project-out-of-anytime).
func projectEdit(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("project edit", g)
	parent := fs.String("parent", "", "the parent project: name, id or unique id prefix; none for the top level")
	on := fs.Bool("reusable", false, "make it a reusable list")
	off := fs.Bool("no-reusable", false, "make it an ordinary project again")
	aisles := fs.Bool("aisles", false, "sort new items into aisle sections")
	noAisles := fs.Bool("no-aisles", false, "stop sorting new items into aisle sections")
	anytime := fs.Bool("anytime", false, "show its tasks in Anytime again")
	noAnytime := fs.Bool("no-anytime", false, "keep its tasks, and its sub-projects', out of Anytime")
	pos, err := a.parse(g, fs, "project edit", args)
	if err != nil {
		return a.helpOr("project", err)
	}
	const usage = "usage: ot project edit <ref> [--parent <project>|none] [--reusable|--no-reusable] [--aisles|--no-aisles] [--anytime|--no-anytime]"
	if len(pos) != 1 {
		return usageErr(usage)
	}
	if (*on && *off) || (*aisles && *noAisles) || (*anytime && *noAnytime) {
		return usageErr("--reusable and --no-reusable (or --aisles and --no-aisles, --anytime and --no-anytime) cannot be combined")
	}
	patch := map[string]any{}
	if *on || *off {
		patch["reusable"] = *on
	}
	if *aisles || *noAisles {
		patch["aisles"] = *aisles
	}
	if *anytime || *noAnytime {
		patch["out_of_anytime"] = *noAnytime
	}
	moving := visited(fs)["parent"]
	if moving && strings.TrimSpace(*parent) == "" {
		return usageErr("--parent takes a project, or none for the top level")
	}
	if len(patch) == 0 && !moving {
		return usageErr(usage)
	}
	if !moving {
		return projectPatch(a, ctx, g, pos[0], patch, "edited")
	}
	return projectPatchWith(a, ctx, g, pos[0], "edited", func(all []project, p *project) (map[string]any, error) {
		to := ""
		if !isNone(*parent) {
			np, err := parentProject(all, *parent, p.ID)
			if err != nil {
				return nil, err
			}
			to = np.ID
		}
		from := ""
		if p.ParentID != nil {
			from = *p.ParentID
		}
		if to == from {
			// Already there: the same value, so the write changes nothing.
			patch["parent_id"] = p.ParentID
			return patch, nil
		}
		// Last among its new siblings, as the web app's Move to puts it; the server keeps
		// its workspace when it becomes a top-level project (issue 544).
		if to == "" {
			patch["parent_id"] = nil
		} else {
			patch["parent_id"] = to
		}
		patch["position"] = lastAmongSiblings(all, p.ID, to, float64(a.Now().UnixMilli()))
		return patch, nil
	})
}
