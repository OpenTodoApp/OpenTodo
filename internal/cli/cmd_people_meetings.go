package cli

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/persons"
)

// The meetings of a day with the people you keep, and what is good to know
// before each (OpenSpec change people-briefing), under the token rules of
// `ot people`.

type metPerson struct {
	Person json.RawMessage `json:"person"`
	Open   json.RawMessage `json:"open_tasks"`
}

type meetingOut struct {
	Event  json.RawMessage `json:"event"`
	People []metPerson     `json:"people"`
}

func peopleMeetings(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people meetings", g)
	on := fs.String("on", "today", "the day")
	pos, err := a.parse(g, fs, "people meetings", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) != 0 {
		return usageErr("usage: ot people meetings [--on day]")
	}
	day, err := resolveDate(*on, a.Now())
	if err != nil {
		return err
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	page, err := s.c.events(ctx, day, day)
	if ee, ok := errors.AsType[*exitError](err); ok && ee.jsonCode == "feeds_disabled" {
		page, err = &eventPage{}, nil
	}
	if err != nil {
		return err
	}
	rows, err := s.people(ctx)
	if err != nil {
		return err
	}
	book, byID, asked := bookOf(rows), map[string]personRow{}, map[string][]byte{}
	for _, p := range rows {
		byID[p.ID] = p
	}
	out := []meetingOut{}
	for _, e := range page.Events {
		if e.AllDay || e.over(a.Now()) {
			continue
		}
		m := meetingOut{Event: e.Raw}
		for _, in := range book.In(e.Summary, e.Guests) {
			if persons.Away(in) {
				continue
			}
			p := byID[in.String("id")]
			raw, ok := asked[p.ID]
			if !ok {
				if raw, _, err = s.c.do(ctx, http.MethodGet, "/people/"+url.PathEscape(p.ID)+"/tasks"+a.habitQuery(nil), nil, nil); err != nil {
					return err
				}
				asked[p.ID] = raw
			}
			var tasks struct {
				Open json.RawMessage `json:"open_tasks"`
			}
			_ = json.Unmarshal(raw, &tasks)
			m.People = append(m.People, metPerson{p.Raw, tasks.Open})
			if g.json {
				continue
			}
			if len(m.People) == 1 {
				if len(out) > 0 {
					fmt.Fprintln(a.Stdout)
				}
				fmt.Fprintf(a.Stdout, "%s  %s\n", eventClock(e), e.Summary)
			}
			if err := s.printBrief(a, ctx, p, day, raw); err != nil {
				return err
			}
		}
		if len(m.People) > 0 {
			out = append(out, m)
		}
	}
	if g.json {
		return a.printJSON(out)
	}
	if len(out) == 0 {
		fmt.Fprintln(a.Stdout, "No meeting with somebody you keep.")
	}
	return nil
}

// printBrief is what to have in mind about one person: when you were in touch,
// the days that come up, what to remember, and what is open.
func (s *noteSession) printBrief(a *App, ctx context.Context, p personRow, day string, tasks []byte) error {
	fmt.Fprintf(a.Stdout, "\n%s  %s\n", shortID(p.ID), p.Name)
	e, soon := entityOf(p), false
	if on := e.String("heard_on"); on != "" {
		fmt.Fprintf(a.Stdout, "  heard from: %s\n", on)
	}
	for _, n := range persons.Coming(e, day) {
		if n.In <= persons.SoonDays {
			soon = true
			fmt.Fprintf(a.Stdout, "  %s\n", dateWords(n))
		}
	}
	if soon && p.Gifts != "" {
		fmt.Fprintf(a.Stdout, "  gift ideas: %s\n", strings.ReplaceAll(p.Gifts, "\n", ", "))
	}
	if p.Remember != "" {
		fmt.Fprintf(a.Stdout, "\n%s\n", p.Remember)
	}
	return s.printPersonTasks(a, tasks)
}
