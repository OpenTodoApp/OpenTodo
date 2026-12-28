package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The diary (OpenSpec change people-diary): the moments kept with people,
// through /api/v1/moments, under the token rules of `ot people`.

// moments are the kept moments in the order of the diary, decrypted where this
// machine can.
func (s *noteSession) moments(ctx context.Context) ([]opsync.Entity, error) {
	raw, _, err := s.c.do(ctx, http.MethodGet, "/moments", nil, nil)
	if err != nil {
		return nil, err
	}
	var page struct {
		Moments []opsync.Entity `json:"moments"`
	}
	if err := json.Unmarshal(raw, &page); err != nil {
		return nil, fmt.Errorf("decode moments: %w", err)
	}
	for _, m := range page.Moments {
		for _, field := range []string{"text", "place"} {
			v, ok := s.open("moment", m.String("id"), field, m.String(field))
			if !ok {
				v = encryptedText
			}
			m[field], _ = json.Marshal(v)
		}
	}
	return persons.Moments(page.Moments), nil
}

func peopleDiary(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people diary", g)
	pos, err := a.parse(g, fs, "people diary", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	rows, err := s.moments(ctx)
	if err != nil {
		return err
	}
	if len(pos) > 0 {
		p, err := s.resolvePerson(ctx, strings.Join(pos, " "))
		if err != nil {
			return err
		}
		rows = slices.DeleteFunc(rows, func(m opsync.Entity) bool { return !persons.With(m, p.ID) })
	}
	if g.json {
		return a.printJSON(rows)
	}
	if len(rows) == 0 {
		fmt.Fprintln(a.Stdout, "No moments.")
		return nil
	}
	people, err := s.people(ctx)
	if err != nil {
		return err
	}
	names := map[string]string{}
	for _, p := range people {
		names[p.ID] = p.Name
	}
	tbl := newTable("ID", "DAY", "KIND", "WITH", "PLACE", "TEXT")
	for _, m := range rows {
		var with []string
		for _, id := range persons.MomentPeople(m) {
			if names[id] != "" {
				with = append(with, names[id])
			}
		}
		tbl.add(cell{text: shortID(m.String("id")), style: styleCyan}, plain(m.String("date")), plain(m.String("kind")), plain(strings.Join(with, ", ")),
			plain(m.String("place")), plain(strings.Join(strings.Fields(m.String("text")), " ")))
	}
	tbl.render(a.Stdout, a.color())
	return nil
}

func peopleMoment(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people moment", g)
	on := fs.String("on", "", "the day: YYYY-MM-DD, today, yesterday or a weekday")
	place := fs.String("place", "", "where it was")
	call := fs.Bool("call", false, "it was a call")
	message := fs.Bool("message", false, "it was a message")
	var with stringList
	fs.Var(&with, "with", "somebody else who was there (repeatable)")
	pos, err := a.parse(g, fs, "people moment", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) < 2 || *call && *message {
		return usageErr("usage: ot people moment <id|name> <text> [--on day] [--place P] [--call|--message] [--with <id|name>]")
	}
	day, err := dayOf(*on, a.Now())
	if err != nil {
		return err
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	if s.encrypted {
		return &exitError{code: ExitNotPermitted, jsonCode: "encryption_enabled", msg: "this account uses end-to-end encryption: keep moments in the app. Nothing was sent."}
	}
	var there []string
	for _, ref := range append([]string{pos[0]}, with...) {
		p, err := s.resolvePerson(ctx, ref)
		if err != nil {
			return err
		}
		if !slices.Contains(there, p.ID) {
			there = append(there, p.ID)
		}
	}
	kind := "together"
	switch {
	case *call:
		kind = "call"
	case *message:
		kind = "message"
	}
	raw, _, err := s.c.do(ctx, http.MethodPost, "/moments", map[string]any{
		"date": day.Format(time.DateOnly), "kind": kind, "text": strings.TrimSpace(strings.Join(pos[1:], " ")), "place": strings.TrimSpace(*place), "person_ids": there}, nil)
	if err != nil || a.dryRun() {
		return err
	}
	if g.json {
		return a.printJSON(json.RawMessage(raw))
	}
	var m opsync.Entity
	if err := json.Unmarshal(raw, &m); err != nil {
		return fmt.Errorf("decode a moment: %w", err)
	}
	fmt.Fprintln(a.Stdout, m.String("id"))
	return nil
}

func peopleForget(a *App, ctx context.Context, g *globalFlags, args []string) error {
	return a.removeCmd(ctx, g, args, removeSpec{cmd: "people forget", help: "people", usage: "ot people forget <moment> [--yes]",
		find: func(ctx context.Context, g *globalFlags, ref string) (*removal, error) {
			s, err := a.notesConnect(ctx, g)
			if err != nil {
				return nil, err
			}
			rows, err := s.moments(ctx)
			if err != nil {
				return nil, err
			}
			m, err := resolveRef(rows, ref, "moment", "ot people diary", func(m *opsync.Entity) string { return m.String("id") }, nil, false)
			if err != nil {
				return nil, err
			}
			raw, _ := json.Marshal(*m)
			id, day := m.String("id"), m.String("date")
			return &removal{c: s.c, id: id, name: day, path: "/moments/" + id, raw: raw, prompt: fmt.Sprintf("Delete the moment of %s?", day)}, nil
		}})
}
