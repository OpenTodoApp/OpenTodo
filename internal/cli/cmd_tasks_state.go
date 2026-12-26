package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"
)

// ---- done / reopen / rm ----

func cmdDone(a *App, ctx context.Context, g *globalFlags, args []string) error {
	return setCompleted(a, ctx, g, args, "done", true)
}

func cmdReopen(a *App, ctx context.Context, g *globalFlags, args []string) error {
	return setCompleted(a, ctx, g, args, "reopen", false)
}

func setCompleted(a *App, ctx context.Context, g *globalFlags, args []string, name string, complete bool) error {
	fs := a.flagSet(name, g)
	subtasks := false
	at := ""
	if complete {
		fs.BoolVar(&subtasks, "subtasks", false, "also complete the task's open subtasks, at every depth (the default unless Settings keeps open subtasks; --subtasks=false completes only the task)")
		fs.StringVar(&at, "completed-at", "", "when it was done: YYYY-MM-DD (local) or an RFC 3339 time; also corrects a completed task")
	}
	refs, err := a.parse(g, fs, name, args)
	if err != nil {
		return a.helpOr(name, err)
	}
	if len(refs) == 0 {
		return usageErr("usage: ot %s <ref>...", name)
	}
	var when *time.Time
	if at != "" {
		w, err := completedAtOf(at, a.Now())
		if err != nil {
			return err
		}
		when = &w
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	// An agent token completes a task now; it cannot say when (GitHub issue 3646).
	if when != nil && a.agentToken(ctx, c) {
		return &exitError{code: ExitNotPermitted, jsonCode: "insufficient_scope", msg: "an agent token completes tasks now and cannot set --completed-at; nothing was sent"}
	}
	all, err := c.tasks(ctx)
	if err != nil {
		return err
	}
	targets, refOf, err := resolveTaskRefs(all, refs)
	if err != nil {
		return err
	}
	if complete && !visited(fs)["subtasks"] {
		// Like the app: a completion completes the open subtasks unless the user keeps them (keep-open-subtasks D4).
		keep, err := c.keepsOpenSubtasks(ctx)
		if err != nil {
			return err
		}
		subtasks = !keep
	}
	if subtasks {
		targets = withSubtasks(all, targets, refOf, func(t task) bool { return t.CompletedAt == nil })
	}
	var value any
	status := "reopened"
	if complete {
		value = a.Now().UnixMilli()
		status = "completed"
	}
	if when != nil {
		for _, t := range targets {
			// Completing an open series moves it to its next date; the date asked for would not stay.
			if t.CompletedAt == nil && t.Recurrence != nil && *t.Recurrence != "" {
				return usageErr("--completed-at: %s repeats; complete it without a date, then correct the completed occurrence", shortID(t.ID))
			}
		}
	}
	results := make([]json.RawMessage, 0, len(targets))
	for _, t := range targets {
		// A completed task given --completed-at: its completion time is corrected, who completed it stays.
		if when != nil && t.CompletedAt != nil {
			ms := completedAtOn(*when, at, int64(*t.CompletedAt), a.Now())
			if ms == int64(*t.CompletedAt) {
				a.target(refOf[t.ID], t.ID, t.Title, "unchanged")
				results = append(results, withStatus(t.Raw, refOf[t.ID], "unchanged"))
				if !g.json {
					fmt.Fprintf(a.Stdout, "%-8s %s  %s\n", "unchanged", shortID(t.ID), t.Title)
				}
				continue
			}
			a.target(refOf[t.ID], t.ID, t.Title, "changed")
			var raw json.RawMessage
			if err := c.patchJSON(ctx, "/tasks/"+t.ID, map[string]any{"completed_at": ms}, &raw); err != nil {
				return err
			}
			results = append(results, withStatus(raw, refOf[t.ID], "changed"))
			if !g.json {
				fmt.Fprintf(a.Stdout, "%-8s %s  %s\n", "changed", shortID(t.ID), t.Title)
			}
			continue
		}
		// Already in the requested state: report it, send nothing (design D5).
		if (t.CompletedAt != nil) == complete {
			a.target(refOf[t.ID], t.ID, t.Title, "unchanged")
			results = append(results, withStatus(t.Raw, refOf[t.ID], "unchanged"))
			if !g.json {
				fmt.Fprintf(a.Stdout, "%-8s %s  %s\n", "unchanged", shortID(t.ID), t.Title)
			}
			continue
		}
		a.target(refOf[t.ID], t.ID, t.Title, status)
		sent := value
		if when != nil {
			sent = completedAtOn(*when, at, a.Now().UnixMilli(), a.Now())
		}
		var raw json.RawMessage
		if err := c.patchJSON(ctx, "/tasks/"+t.ID, map[string]any{"completed_at": sent}, &raw); err != nil {
			return err
		}
		results = append(results, withStatus(raw, refOf[t.ID], status))
		if !g.json {
			fmt.Fprintf(a.Stdout, "%-8s %s  %s\n", name, shortID(t.ID), t.Title)
		}
	}
	if g.json {
		if len(results) == 1 {
			return a.printJSON(results[0])
		}
		return a.printRawList(results)
	}
	return nil
}

func cmdRm(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("rm", g)
	yes := fs.Bool("yes", false, "do not ask for confirmation")
	fs.BoolVar(yes, "y", false, "do not ask for confirmation")
	subtasks := fs.Bool("subtasks", false, "also delete the task's subtasks, at every depth")
	refs, err := a.parse(g, fs, "rm", args)
	if err != nil {
		return a.helpOr("rm", err)
	}
	if len(refs) == 0 {
		return usageErr("usage: ot rm <ref>... [--yes]")
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	all, err := c.tasks(ctx)
	if err != nil {
		return err
	}
	targets, refOf, err := resolveTaskRefs(all, refs)
	if err != nil {
		return err
	}
	if *subtasks {
		targets = withSubtasks(all, targets, refOf, func(task) bool { return true })
	}
	// Off a terminal or with --json, a.parse already refused without --yes.
	if !*yes && !a.dryRun() {
		for _, t := range targets {
			fmt.Fprintf(a.Stderr, "  %s  %s\n", shortID(t.ID), t.Title)
		}
		ok, err := a.confirm(fmt.Sprintf("Delete %d task(s)?", len(targets)))
		if err != nil {
			return err
		}
		if !ok {
			return usageErr("aborted")
		}
	}
	results := make([]json.RawMessage, 0, len(targets))
	for _, t := range targets {
		a.target(refOf[t.ID], t.ID, t.Title, "deleted")
		if err := c.delete(ctx, "/tasks/"+t.ID); err != nil {
			return err
		}
		results = append(results, withStatus(t.Raw, refOf[t.ID], "deleted"))
		if !g.json {
			fmt.Fprintf(a.Stdout, "deleted  %s  %s\n", shortID(t.ID), t.Title)
		}
	}
	if g.json {
		if len(results) == 1 {
			return a.printJSON(results[0])
		}
		return a.printRawList(results)
	}
	return nil
}

// completedAtOf reads --completed-at: a local date or an RFC 3339 time, never
// still to come (as the app's Completed editor refuses one).
func completedAtOf(v string, now time.Time) (time.Time, error) {
	v = strings.TrimSpace(v)
	var w time.Time
	if d, err := time.ParseInLocation("2006-01-02", v, now.Location()); err == nil && d.Format("2006-01-02") == v {
		w = d
	} else if t, err := time.Parse(time.RFC3339, v); err == nil {
		w = t
	} else {
		return w, usageErr("--completed-at: use a date (YYYY-MM-DD) or an RFC 3339 time (got %q)", v)
	}
	if w.After(now) {
		return w, usageErr("--completed-at: choose a moment that has passed (got %q)", v)
	}
	return w, nil
}

// completedAtOn is the completion time to send: an RFC 3339 time as given; a
// date keeps the time of day of keep (the stored completion, or now), on that
// local day, and never later than now.
func completedAtOn(when time.Time, given string, keep int64, now time.Time) int64 {
	if len(strings.TrimSpace(given)) != len("2006-01-02") {
		return when.UnixMilli()
	}
	k := time.UnixMilli(keep).In(now.Location())
	d := time.Date(when.Year(), when.Month(), when.Day(), k.Hour(), k.Minute(), k.Second(), 0, now.Location())
	if d.After(now) {
		d = now
	}
	return d.UnixMilli()
}
