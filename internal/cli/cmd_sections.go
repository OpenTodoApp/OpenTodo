package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
)

// Section commands (GitHub issue 3647): list a project's sections and add one, and
// the section of a task in `ot add` and `ot edit` (--section). A section is named
// by its id, a unique id prefix or its name (ignoring case), always within one
// project, so a name in another project never matches.

// sectionEntry is a section as GET /api/v1/sections returns it.
type sectionEntry struct {
	ID        string          `json:"id"`
	Name      string          `json:"name"`
	ProjectID string          `json:"project_id"`
	Position  float64         `json:"position"`
	DeletedAt *float64        `json:"deleted_at"`
	Raw       json.RawMessage `json:"-"`
}

func (c *client) sectionEntries(ctx context.Context) ([]sectionEntry, error) {
	return listRows(ctx, c, "/sections", "sections", "section", func(s *sectionEntry, raw json.RawMessage) { s.Raw = raw })
}

// projectSections are the live sections of one project, in their order.
func projectSections(all []sectionEntry, projectID string) []sectionEntry {
	out := make([]sectionEntry, 0)
	for _, s := range all {
		if s.ProjectID == projectID && s.DeletedAt == nil {
			out = append(out, s)
		}
	}
	sort.SliceStable(out, func(i, j int) bool { return out[i].Position < out[j].Position })
	return out
}

// findSection matches a section of the project by id, name (ignoring case) or unique id prefix.
func findSection(ss []sectionEntry, ref, projectName string) (*sectionEntry, error) {
	ref = strings.TrimSpace(ref)
	var byName, byPrefix []*sectionEntry
	for i := range ss {
		s := &ss[i]
		if s.ID == ref {
			return s, nil
		}
		if strings.EqualFold(strings.TrimSpace(s.Name), ref) {
			byName = append(byName, s)
		}
		if ref != "" && strings.HasPrefix(s.ID, ref) {
			byPrefix = append(byPrefix, s)
		}
	}
	switch {
	case len(byName) == 1:
		return byName[0], nil
	case len(byName) > 1:
		return nil, usageErr("%d sections of %s are named %q; use the id (see `ot section list --project %q`)", len(byName), projectName, ref, projectName)
	case len(byPrefix) == 1:
		return byPrefix[0], nil
	case len(byPrefix) > 1:
		return nil, usageErr("%q matches several section ids; use a longer prefix", ref)
	}
	names := make([]string, 0, len(ss))
	for _, s := range ss {
		names = append(names, s.Name)
	}
	if len(names) == 0 {
		return nil, usageErr("%s has no sections (add one with `ot section add <name> --project %q`)", projectName, projectName)
	}
	return nil, usageErr("no section %q in %s; its sections: %s", ref, projectName, strings.Join(names, ", "))
}

// sectionOf resolves --section within a project for `ot add` and `ot edit`: `none`
// (edit only) is null, anything else a section of that project.
func (a *App) sectionOf(ctx context.Context, c *client, ref string, p *project) (any, error) {
	if strings.EqualFold(strings.TrimSpace(ref), "none") {
		return nil, nil
	}
	all, err := c.sectionEntries(ctx)
	if err != nil {
		return nil, err
	}
	s, err := findSection(projectSections(all, p.ID), ref, p.Name)
	if err != nil {
		return nil, err
	}
	return s.ID, nil
}

func cmdSection(a *App, ctx context.Context, g *globalFlags, args []string) error {
	if len(args) == 0 {
		return usageErr("usage: ot section list|add ... --project <name>")
	}
	sub, rest := args[0], args[1:]
	switch sub {
	case "list", "ls":
		return sectionList(a, ctx, g, rest)
	case "add", "create":
		return sectionAdd(a, ctx, g, rest)
	}
	return usageErr("unknown section command %q (expected list or add)", sub)
}

// sectionProject parses the shared --project flag of the section commands.
func (a *App) sectionProject(ctx context.Context, c *client, ref string) (*project, error) {
	if strings.TrimSpace(ref) == "" {
		return nil, usageErr("--project is required: sections belong to a project")
	}
	projects, err := c.projects(ctx)
	if err != nil {
		return nil, err
	}
	return findProject(projects, ref)
}

func sectionList(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("section list", g)
	ref := fs.String("project", "", "project name or id")
	pos, err := a.parse(g, fs, "section list", args)
	if err != nil {
		return a.helpOr("section", err)
	}
	if len(pos) > 0 {
		return usageErr("section list takes no arguments (got %q); did you mean --project %q?", pos[0], pos[0])
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	p, err := a.sectionProject(ctx, c, *ref)
	if err != nil {
		return err
	}
	all, err := c.sectionEntries(ctx)
	if err != nil {
		return err
	}
	shown := projectSections(all, p.ID)
	if g.json {
		raws := make([]json.RawMessage, 0, len(shown))
		for _, s := range shown {
			raws = append(raws, s.Raw)
		}
		return a.printRawList(raws)
	}
	if len(shown) == 0 {
		fmt.Fprintln(a.Stdout, "No sections.")
		return nil
	}
	tbl := newTable("ID", "NAME")
	for _, s := range shown {
		tbl.add(cell{text: shortID(s.ID), style: styleCyan}, plain(s.Name))
	}
	tbl.render(a.Stdout, a.color())
	return nil
}

func sectionAdd(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("section add", g)
	ref := fs.String("project", "", "project name or id")
	key := fs.String("idempotency-key", "", "retry-safe create")
	pos, err := a.parse(g, fs, "section add", args)
	if err != nil {
		return a.helpOr("section", err)
	}
	name := strings.TrimSpace(strings.Join(pos, " "))
	if name == "" {
		return usageErr("usage: ot section add <name> --project <name>")
	}
	headers, err := idempotencyHeaders(visited(fs)["idempotency-key"], *key)
	if err != nil {
		return err
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	p, err := a.sectionProject(ctx, c, *ref)
	if err != nil {
		return err
	}
	raw, _, err := c.do(ctx, "POST", "/sections", map[string]any{"name": name, "project_id": p.ID}, headers)
	if err != nil {
		return err
	}
	if g.json {
		return a.printJSON(json.RawMessage(raw))
	}
	var s sectionEntry
	_ = json.Unmarshal(raw, &s)
	fmt.Fprintln(a.Stdout, s.ID)
	return nil
}

// fillSection sets section_id for --section on `ot add` (task nil) and `ot edit`:
// the section is looked up in the project the task ends up in (the body's
// project_id, else the edited task's), so a section of another project never matches.
func (a *App) fillSection(ctx context.Context, c *client, ref string, t *task, body map[string]any) error {
	pid := ""
	if v, has := body["project_id"]; has {
		pid, _ = v.(string)
	} else if t != nil && t.ProjectID != nil {
		pid = *t.ProjectID
	}
	if strings.EqualFold(strings.TrimSpace(ref), "none") {
		if t == nil {
			return usageErr("--section none only makes sense with `ot edit`")
		}
		body["section_id"] = nil
		return nil
	}
	if pid == "" {
		return usageErr("--section needs a project: the Inbox has no sections (pass --project)")
	}
	projects, err := c.projects(ctx)
	if err != nil {
		return err
	}
	p, err := findProject(projects, pid)
	if err != nil {
		return err
	}
	id, err := a.sectionOf(ctx, c, ref, p)
	if err != nil {
		return err
	}
	body["section_id"] = id
	return nil
}

// placeNew sets a new task's parent (--parent) and then its section (--section),
// which is looked up in the project the parent may have chosen.
func (a *App) placeNew(ctx context.Context, c *client, f *taskFlags, set map[string]bool, body map[string]any) error {
	if set["parent"] {
		if err := addParent(ctx, c, f.parent, body); err != nil {
			return err
		}
	}
	if set["section"] {
		return a.fillSection(ctx, c, f.section, nil, body)
	}
	return nil
}
