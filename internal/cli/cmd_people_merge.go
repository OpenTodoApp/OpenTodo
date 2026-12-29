package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
)

// Two people who are one (OpenSpec change people-merge, design D5).

func peopleSame(a *App, ctx context.Context, g *globalFlags, args []string) error {
	pos, err := a.parse(g, a.flagSet("people same", g), "people same", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) != 0 {
		return usageErr("usage: ot people same")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	raw, _, err := s.c.do(ctx, http.MethodGet, "/people/same", nil, nil)
	if err != nil {
		return err
	}
	if g.json {
		return a.printJSON(json.RawMessage(raw))
	}
	var out struct {
		Pairs []struct {
			People []struct{ ID, Name string }
		}
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return err
	}
	for _, p := range out.Pairs {
		if len(p.People) == 2 {
			fmt.Fprintf(a.Stdout, "%s  %s  =  %s  %s\n", shortID(p.People[0].ID), p.People[0].Name, shortID(p.People[1].ID), p.People[1].Name)
		}
	}
	return nil
}

func peopleMerge(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people merge", g)
	yes := fs.Bool("yes", false, "do not ask for confirmation")
	fs.BoolVar(yes, "y", false, "do not ask for confirmation")
	pos, err := a.parse(g, fs, "people merge", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) != 2 {
		return usageErr("usage: ot people merge <id|name> <id|name> [--yes]")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	keep, err := s.resolvePerson(ctx, pos[0])
	if err != nil {
		return err
	}
	other, err := s.resolvePerson(ctx, pos[1])
	if err != nil {
		return err
	}
	if keep.ID == other.ID {
		return usageErr("a person is merged with somebody else")
	}
	a.target(pos[0], keep.ID, keep.Name, "merged")
	if !*yes && !a.dryRun() {
		ok, err := a.confirm(fmt.Sprintf("Make %s (%s) part of %s (%s)?", other.Name, shortID(other.ID), keep.Name, shortID(keep.ID)))
		if err != nil {
			return err
		}
		if !ok {
			return usageErr("aborted")
		}
	}
	raw, _, err := s.c.do(ctx, http.MethodPost, "/people/"+url.PathEscape(keep.ID)+"/merge", map[string]any{"other": other.ID}, nil)
	if err != nil || a.dryRun() {
		return err
	}
	if g.json {
		return a.printJSON(json.RawMessage(raw))
	}
	fmt.Fprintf(a.Stdout, "merged  %s  %s\n", shortID(keep.ID), keep.Name)
	return nil
}
