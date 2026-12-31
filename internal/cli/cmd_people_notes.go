package cli

import (
	"context"
	"fmt"
	"strings"
)

// `ot people notes <ref>` (OpenSpec change people-in-notes, design D5): the
// notes that link to a person, computed on this machine like `ot notes links`.

type personNotesOut struct {
	ID         string           `json:"id"`
	Name       string           `json:"name"`
	LinkedFrom []noteLinkedFrom `json:"linked_from"`
}

func peopleNotes(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people notes", g)
	pos, err := a.parse(g, fs, "people notes", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) == 0 {
		return usageErr("usage: ot people notes <id|name>")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	// Links live in the text: on an encrypted account they need the key.
	if err := s.requireKey(); err != nil {
		return err
	}
	p, err := s.resolvePerson(ctx, strings.Join(pos, " "))
	if err != nil {
		return err
	}
	rows, _, err := s.loadRows(ctx, "all", false)
	if err != nil {
		return err
	}
	was := make([]string, len(p.MergedIDs))
	for i, id := range p.MergedIDs {
		was[i] = "person:" + id
	}
	out := personNotesOut{ID: p.ID, Name: p.Name, LinkedFrom: linkedFrom(rows, "person:"+p.ID, was...)}
	if g.json {
		return a.printJSON(out)
	}
	if len(out.LinkedFrom) == 0 {
		fmt.Fprintf(a.Stdout, "No notes link to %s.\n", p.Name)
		return nil
	}
	tbl := newTable("KIND", "ID", "TITLE")
	for _, l := range out.LinkedFrom {
		tbl.add(cell{text: l.Kind, style: styleDim}, cell{text: shortID(l.ID), style: styleCyan}, plain(l.Title))
	}
	tbl.render(a.Stdout, a.color())
	return nil
}
