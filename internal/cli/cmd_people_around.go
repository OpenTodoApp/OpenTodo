package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Where people live, what they are to each other and lines of one's own (OpenSpec
// change people-orbit), under the token rules of `ot people`.

// personDetails reads --detail "Shoe size=42"; an empty one leaves none.
func personDetails(given []string) ([]opsync.PersonDetail, error) {
	out := []opsync.PersonDetail{}
	for _, d := range given {
		if strings.TrimSpace(d) == "" {
			continue
		}
		label, value, ok := strings.Cut(d, "=")
		if label, value = strings.TrimSpace(label), strings.TrimSpace(value); !ok || label == "" || value == "" {
			return nil, usageErr("invalid --detail %q: use \"What it is=text\"", d)
		}
		out = append(out, opsync.PersonDetail{Label: label, Value: value})
	}
	return out, nil
}

type tieRow struct {
	PersonID string `json:"person_id"`
	Name     string `json:"name"`
	Kind     string `json:"kind"`
}

// tieLines read "Mum: parent". An encrypted account's kinds are read in the app.
func (s *noteSession) tieLines(ctx context.Context, raw json.RawMessage) ([]string, error) {
	var page struct {
		Ties []tieRow `json:"ties"`
	}
	if err := json.Unmarshal(raw, &page); err != nil {
		return nil, fmt.Errorf("decode ties: %w", err)
	}
	var people []personRow
	if s.encrypted && len(page.Ties) > 0 {
		var err error
		if people, err = s.people(ctx); err != nil {
			return nil, err
		}
	}
	var out []string
	for _, t := range page.Ties {
		if s.encrypted {
			if i := slices.IndexFunc(people, func(p personRow) bool { return p.ID == t.PersonID }); i >= 0 {
				t.Name = people[i].Name
			}
			t.Kind = encryptedText
		}
		out = append(out, t.Name+": "+t.Kind)
	}
	return out, nil
}

// aroundLines are what `ot people show` says about the place, the ties and the details.
func (s *noteSession) aroundLines(ctx context.Context, p personRow, now time.Time) ([]string, error) {
	var out []string
	if p.LivesIn != "" {
		out = append(out, "lives in: "+p.LivesIn)
	}
	if zone, err := time.LoadLocation(p.Timezone); err == nil && p.Timezone != "" {
		out = append(out, "time there: "+now.In(zone).Format("15:04"))
	}
	raw, _, err := s.c.do(ctx, http.MethodGet, "/people/"+url.PathEscape(p.ID)+"/ties", nil, nil)
	if err != nil {
		return nil, err
	}
	ties, err := s.tieLines(ctx, raw)
	if err != nil {
		return nil, err
	}
	var details []opsync.PersonDetail
	_ = json.Unmarshal(p.Details, &details)
	for _, d := range details {
		out = append(out, d.Label+": "+d.Value)
	}
	return append(out, ties...), nil
}

func peopleTie(a *App, ctx context.Context, g *globalFlags, args []string, verb string) error {
	fs := a.flagSet("people "+verb, g)
	pos, err := a.parse(g, fs, "people "+verb, args)
	if err != nil {
		return a.helpOr("people", err)
	}
	kind := ""
	if len(pos) > 2 {
		kind = strings.TrimSpace(strings.Join(pos[2:], " "))
	}
	if verb == "tie" && kind == "" {
		return usageErr("usage: ot people tie <id|name> <id|name> <what the second is to the first>")
	}
	if verb == "untie" && len(pos) != 2 {
		return usageErr("usage: ot people untie <id|name> <id|name>")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	if s.encrypted && verb == "tie" {
		return &exitError{code: ExitNotPermitted, jsonCode: "encryption_enabled", msg: "this account uses end-to-end encryption: tie people in the app. Nothing was sent."}
	}
	p, err := s.resolvePerson(ctx, pos[0])
	if err != nil {
		return err
	}
	other, err := s.resolvePerson(ctx, pos[1])
	if err != nil {
		return err
	}
	if p.ID == other.ID {
		return usageErr("a tie is between two different people")
	}
	method, body, done := http.MethodDelete, any(nil), "untied"
	if verb == "tie" {
		method, body, done = http.MethodPut, map[string]any{"kind": kind}, "tied"
	}
	a.target(pos[0], p.ID, p.Name, done)
	raw, _, err := s.c.do(ctx, method, "/people/"+url.PathEscape(p.ID)+"/ties/"+url.PathEscape(other.ID), body, nil)
	if err != nil || a.dryRun() {
		return err
	}
	if g.json {
		return a.printJSON(raw)
	}
	lines, err := s.tieLines(ctx, raw)
	if err != nil {
		return err
	}
	fmt.Fprintf(a.Stdout, "%s  %s\n", shortID(p.ID), p.Name)
	for _, l := range lines {
		fmt.Fprintf(a.Stdout, "  %s\n", l)
	}
	return nil
}
