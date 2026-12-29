package cli

import (
	"context"
	"errors"
	"fmt"
	"io"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/notelinks"
)

// `ot notes links <ref>` (OpenSpec change note-links, design D6): the items a
// note links to and the notes that link to it, computed on this machine over
// the notes the API returned (internal/notelinks, the grammar the app uses), so
// an unlocked encrypted profile works; a locked one stops with
// encryption_enabled (exit 5). Reads only.

type noteLinkOut struct {
	Kind      string `json:"kind"`
	ID        string `json:"id"`
	Title     string `json:"title"`
	Available bool   `json:"available"`
}

type noteLinkedFrom struct {
	Kind  string `json:"kind"`
	ID    string `json:"id"`
	Title string `json:"title"`
}

type noteLinksOut struct {
	Kind       string           `json:"kind"`
	ID         string           `json:"id"`
	Title      string           `json:"title"`
	Links      []noteLinkOut    `json:"links"`
	LinkedFrom []noteLinkedFrom `json:"linked_from"`
}

func notesLinks(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("notes links", g)
	pos, err := a.parse(g, fs, "notes links", args)
	if err != nil {
		return a.helpOr("notes", err)
	}
	if len(pos) == 0 {
		return usageErr("usage: ot notes links <ref>")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	// Links live in the text: on an encrypted account they need the key.
	if err := s.requireKey(); err != nil {
		return err
	}
	rows, _, err := s.loadRows(ctx, "all", true)
	if err != nil {
		return err
	}
	r, err := resolveNote(rows, strings.Join(pos, " "))
	if err != nil {
		return err
	}
	people, err := s.linkedPeople(ctx, r)
	if err != nil {
		return err
	}
	out := computeNoteLinks(rows, r, people)
	if g.json {
		return a.printJSON(out)
	}
	printNoteLinks(a.Stdout, out, a.color())
	return nil
}

// computeNoteLinks reads the links of r's text and the rows whose text links to r.
// people are the names of the saved people it may link to, by id.
func computeNoteLinks(rows []noteRow, r *noteRow, people map[string]string) noteLinksOut {
	byKey := make(map[string]*noteRow, len(rows))
	for i := range rows {
		byKey[rows[i].kind+":"+rows[i].id] = &rows[i]
	}
	out := noteLinksOut{Kind: r.kind, ID: r.id, Title: r.shownTitle(), Links: []noteLinkOut{}, LinkedFrom: linkedFrom(rows, r.kind+":"+r.id)}
	for _, l := range notelinks.Targets(r.searchText) {
		o := noteLinkOut{Kind: l.Kind, ID: l.ID, Title: l.Label}
		if t, ok := byKey[l.Key()]; ok {
			o.Title, o.Available = t.shownTitle(), true
		} else if name, ok := people[l.ID]; ok && l.Kind == notelinks.KindPerson {
			o.Title, o.Available = name, true
		}
		out.Links = append(out.Links, o)
	}
	return out
}

// linkedPeople is the names of the saved people when r links to one, by id;
// none for a token that may not read people, whose links read "not found".
func (s *noteSession) linkedPeople(ctx context.Context, r *noteRow) (map[string]string, error) {
	if !slices.ContainsFunc(notelinks.Targets(r.searchText), func(l notelinks.Link) bool { return l.Kind == notelinks.KindPerson }) {
		return nil, nil
	}
	rows, err := s.people(ctx)
	if ee, ok := errors.AsType[*exitError](err); ok && ee.code == ExitNotPermitted {
		return nil, nil
	}
	names := make(map[string]string, len(rows))
	for _, p := range rows {
		names[p.ID] = p.Name
	}
	// One merged into another reads as who they are now.
	for _, p := range rows {
		for _, id := range p.MergedIDs {
			if _, live := names[id]; !live {
				names[id] = p.Name
			}
		}
	}
	return names, err
}

// linkedFrom lists the rows whose text links to the item self ("<kind>:<id>");
// rows are newest first, so linked references are too. also are other names of
// the item: the people merged into one.
func linkedFrom(rows []noteRow, self string, also ...string) []noteLinkedFrom {
	out := []noteLinkedFrom{}
	for i := range rows {
		src := &rows[i]
		if src.kind+":"+src.id == self {
			continue
		}
		for _, l := range notelinks.Targets(src.searchText) {
			if l.Key() == self || slices.Contains(also, l.Key()) {
				out = append(out, noteLinkedFrom{Kind: src.kind, ID: src.id, Title: src.shownTitle()})
				break
			}
		}
	}
	return out
}

func printNoteLinks(w io.Writer, out noteLinksOut, color bool) {
	section := func(name string, n int, rows func(t *table)) {
		fmt.Fprintf(w, "%s (%d)\n", name, n)
		if n == 0 {
			fmt.Fprintln(w, "  none")
			return
		}
		tbl := newTable("KIND", "ID", "TITLE")
		rows(tbl)
		tbl.render(w, color)
	}
	section("Links to", len(out.Links), func(t *table) {
		for _, l := range out.Links {
			kind := l.Kind
			if !l.Available {
				kind += " (not found)"
			}
			t.add(cell{text: kind, style: styleDim}, cell{text: shortID(l.ID), style: styleCyan}, plain(l.Title))
		}
	})
	fmt.Fprintln(w)
	section("Linked references", len(out.LinkedFrom), func(t *table) {
		for _, l := range out.LinkedFrom {
			t.add(cell{text: l.Kind, style: styleDim}, cell{text: shortID(l.ID), style: styleCyan}, plain(l.Title))
		}
	})
}
