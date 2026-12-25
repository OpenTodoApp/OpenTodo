package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
)

// Label commands (OpenSpec change cli-label-commands, #3298): list, add, rename
// and rm the account's labels, like `ot project`. A label is named by its id, a
// unique id prefix or its name (ignoring case).

// labelEntry is a label as GET /api/v1/labels returns it.
type labelEntry struct {
	ID        string          `json:"id"`
	Name      string          `json:"name"`
	Color     string          `json:"color"`
	DeletedAt *string         `json:"deleted_at"`
	Raw       json.RawMessage `json:"-"`
}

func (c *client) labelEntries(ctx context.Context) ([]labelEntry, error) {
	return listRows(ctx, c, "/labels", "labels", "label", func(l *labelEntry, raw json.RawMessage) { l.Raw = raw })
}

func findLabelEntry(ls []labelEntry, ref string) (*labelEntry, error) {
	ref = strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(ref), "@"))
	var byName, byPrefix []*labelEntry
	for i := range ls {
		l := &ls[i]
		if l.DeletedAt != nil {
			continue
		}
		if l.ID == ref {
			return l, nil
		}
		if strings.EqualFold(strings.TrimSpace(l.Name), ref) {
			byName = append(byName, l)
		}
		if ref != "" && strings.HasPrefix(l.ID, ref) {
			byPrefix = append(byPrefix, l)
		}
	}
	switch {
	case len(byName) == 1:
		return byName[0], nil
	case len(byName) > 1:
		return nil, usageErr("%d labels are named %q; use the id (see `ot label list`)", len(byName), ref)
	case len(byPrefix) == 1:
		return byPrefix[0], nil
	case len(byPrefix) > 1:
		return nil, usageErr("%q matches several label ids; use a longer prefix", ref)
	}
	return nil, usageErr("no label %q (see `ot label list`)", ref)
}

func cmdLabel(a *App, ctx context.Context, g *globalFlags, args []string) error {
	if len(args) == 0 {
		return usageErr("usage: ot label list|add|rename|rm ...")
	}
	sub, rest := args[0], args[1:]
	switch sub {
	case "list", "ls":
		return labelList(a, ctx, g, rest)
	case "add", "create":
		return labelAdd(a, ctx, g, rest)
	case "rename":
		return labelRename(a, ctx, g, rest)
	case "rm", "delete":
		return labelRm(a, ctx, g, rest)
	}
	return usageErr("unknown label command %q (expected list, add, rename or rm)", sub)
}

func labelList(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("label list", g)
	pos, err := a.parse(g, fs, "label list", args)
	if err != nil {
		return a.helpOr("label", err)
	}
	if len(pos) > 0 {
		return usageErr("label list takes no arguments (got %q)", pos[0])
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	all, err := c.labelEntries(ctx)
	if err != nil {
		return err
	}
	shown := make([]labelEntry, 0, len(all))
	for _, l := range all {
		if l.DeletedAt == nil {
			shown = append(shown, l)
		}
	}
	sort.SliceStable(shown, func(i, j int) bool { return strings.ToLower(shown[i].Name) < strings.ToLower(shown[j].Name) })
	if g.json {
		raws := make([]json.RawMessage, 0, len(shown))
		for _, l := range shown {
			raws = append(raws, l.Raw)
		}
		return a.printRawList(raws)
	}
	if len(shown) == 0 {
		fmt.Fprintln(a.Stdout, "No labels.")
		return nil
	}
	tbl := newTable("ID", "NAME", "COLOR")
	for _, l := range shown {
		tbl.add(cell{text: shortID(l.ID), style: styleCyan}, plain(l.Name), plain(l.Color))
	}
	tbl.render(a.Stdout, a.color())
	return nil
}

func labelAdd(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("label add", g)
	color := fs.String("color", "", "colour as #rrggbb")
	pos, err := a.parse(g, fs, "label add", args)
	if err != nil {
		return a.helpOr("label", err)
	}
	name := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(strings.Join(pos, " ")), "@"))
	if name == "" {
		return usageErr("usage: ot label add <name> [--color <#rrggbb>]")
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	body := map[string]any{"name": name}
	if *color != "" {
		body["color"] = *color
	}
	var raw json.RawMessage
	if err := c.postJSON(ctx, "/labels", body, &raw); err != nil {
		return err
	}
	if g.json {
		return a.printJSON(raw)
	}
	var l labelEntry
	_ = json.Unmarshal(raw, &l)
	fmt.Fprintln(a.Stdout, l.ID)
	return nil
}

func labelRename(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("label rename", g)
	pos, err := a.parse(g, fs, "label rename", args)
	if err != nil {
		return a.helpOr("label", err)
	}
	if len(pos) < 2 {
		return usageErr("usage: ot label rename <ref> <new-name>")
	}
	name := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(strings.Join(pos[1:], " ")), "@"))
	if name == "" {
		return usageErr("the new name cannot be empty")
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	all, err := c.labelEntries(ctx)
	if err != nil {
		return err
	}
	l, err := findLabelEntry(all, pos[0])
	if err != nil {
		return err
	}
	a.target(pos[0], l.ID, l.Name, "")
	var raw json.RawMessage
	if err := c.patchJSON(ctx, "/labels/"+l.ID, map[string]any{"name": name}, &raw); err != nil {
		return err
	}
	if g.json {
		return a.printJSON(raw)
	}
	var updated labelEntry
	_ = json.Unmarshal(raw, &updated)
	fmt.Fprintf(a.Stdout, "%-8s %s  %s\n", "renamed", shortID(updated.ID), updated.Name)
	return nil
}

func labelRm(a *App, ctx context.Context, g *globalFlags, args []string) error {
	return a.removeCmd(ctx, g, args, removeSpec{cmd: "label rm", help: "label", usage: "ot label rm <ref> [--yes]",
		find: func(ctx context.Context, g *globalFlags, ref string) (*removal, error) {
			c, _, err := a.connect(g)
			if err != nil {
				return nil, err
			}
			all, err := c.labelEntries(ctx)
			if err != nil {
				return nil, err
			}
			l, err := findLabelEntry(all, ref)
			if err != nil {
				return nil, err
			}
			return &removal{c: c, id: l.ID, name: l.Name, path: "/labels/" + l.ID, raw: l.Raw,
				prompt: fmt.Sprintf("Delete label %q?", l.Name)}, nil
		}})
}
