package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
)

// peopleRemind sets, changes or takes off the reminder of one of a person's
// days (OpenSpec change people-day-reminders).
func peopleRemind(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("people remind", g)
	day := fs.String("day", "", "which of their days, by its name (default the birthday)")
	before := fs.Int("before", 7, "how many days before the day, 0 to 60")
	off := fs.Bool("off", false, "take the reminder and its task away")
	pos, err := a.parse(g, fs, "people remind", args)
	if err != nil {
		return a.helpOr("people", err)
	}
	if len(pos) == 0 {
		return usageErr("usage: ot people remind <id|name> [--day name] [--before days | --off]")
	}
	s, err := a.notesConnect(ctx, g)
	if err != nil {
		return err
	}
	ref := strings.Join(pos, " ")
	p, err := s.resolvePerson(ctx, ref)
	if err != nil {
		return err
	}
	a.target(ref, p.ID, p.Name, "edited")
	path, method, body := "/people/"+url.PathEscape(p.ID)+"/reminders", http.MethodPut, any(map[string]any{"label": *day, "days_before": *before})
	if *off {
		path, method, body = path+"?label="+url.QueryEscape(*day), http.MethodDelete, nil
	}
	raw, _, err := s.c.do(ctx, method, path, body, nil)
	if err != nil || a.dryRun() {
		return err
	}
	if g.json {
		return a.printJSON(json.RawMessage(raw))
	}
	var out struct {
		Reminders []struct {
			Label string `json:"label"`
			Days  int    `json:"days_before"`
			Task  string `json:"task_id"`
		} `json:"reminders"`
	}
	if err := json.Unmarshal(raw, &out); err != nil {
		return fmt.Errorf("decode reminders: %w", err)
	}
	if len(out.Reminders) == 0 {
		fmt.Fprintf(a.Stdout, "No reminders for %s.\n", p.Name)
	}
	for _, r := range out.Reminders {
		if r.Label == "" {
			r.Label = "Birthday"
		}
		when := fmt.Sprintf("%d days before", r.Days)
		switch r.Days {
		case 0:
			when = "on the day"
		case 1:
			when = "1 day before"
		}
		fmt.Fprintf(a.Stdout, "%s  %s, %s\n", shortID(r.Task), r.Label, when)
	}
	return nil
}
