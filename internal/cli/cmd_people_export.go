package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// peopleExport writes people as vCards (OpenSpec change people-vcard), made on
// this machine: one person, or everybody who is not archived.
func peopleExport(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people export", g)
	out := fs.String("out", "", "write to this file instead of stdout")
	fs.StringVar(out, "o", "", "write to this file instead of stdout")
	pos, err := a.parse(g, fs, "people export", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	var rows []personRow
	if len(pos) > 0 {
		p, err := s.resolvePerson(ctx, strings.Join(pos, " "))
		if err != nil {
			return err
		}
		rows = []personRow{*p}
	} else {
		if rows, err = s.people(ctx); err != nil {
			return err
		}
		rows = slices.DeleteFunc(rows, func(p personRow) bool { return p.Archived })
	}
	var b strings.Builder
	for _, r := range rows {
		if r.Name == encryptedText {
			return authErr("a person is encrypted; run `ot encryption unlock` first")
		}
		var p opsync.Entity
		if err := json.Unmarshal(r.Raw, &p); err != nil {
			return fmt.Errorf("decode a person: %w", err)
		}
		b.WriteString(persons.WriteVcard(p))
	}
	if *out == "" {
		_, err := fmt.Fprint(a.Stdout, b.String())
		return err
	}
	if err := os.WriteFile(*out, []byte(b.String()), 0o600); err != nil {
		return usageErr("write %s: %v", *out, err)
	}
	if g.json {
		return a.printJSON(map[string]any{"file": *out, "bytes": b.Len(), "rows": len(rows)})
	}
	fmt.Fprintf(a.Stdout, "Wrote %d people to %s\n", len(rows), *out)
	return nil
}
