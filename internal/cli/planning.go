package cli

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/daypart"
	"github.com/OpenTodoApp/opentodo/internal/flow"
	"github.com/OpenTodoApp/opentodo/internal/inbox"
	"github.com/OpenTodoApp/opentodo/internal/sector"
)

// Planning fields on `ot add`, `ot edit` and `ot list` (OpenSpec change
// agent-planning-fields, design D6): --deadline, --start, --evening,
// --blocked-by and --location, and the Someday, Anytime and blocked filters.

type planningFlags struct {
	deadline, start, location string
	// part is --part: morning, afternoon, evening or none (day-parts).
	part string
	// energy is --energy: deep, medium, low or none (task-energy).
	energy string
	// sector is --sector: a relative word, a period or none (time-sectors).
	sector  string
	evening bool
	// span and noSpan are --span and --no-span (multi-day-tasks).
	span, noSpan bool
	blockedBy    stringList
}

func (f *planningFlags) bind(fs *flag.FlagSet) {
	fs.StringVar(&f.deadline, "deadline", "", "the day it must be finished by: YYYY-MM-DD, today, tomorrow or a weekday (edit: `none` clears)")
	fs.StringVar(&f.start, "start", "", "someday parks it; a date defers it: YYYY-MM-DD, today, tomorrow or a weekday (edit: `none` clears)")
	fs.BoolVar(&f.evening, "evening", false, "put it in This Evening (edit: --evening=false takes it out)")
	fs.BoolVar(&f.span, "span", false, "draw it across the days from --start to --due, both included (a span needs a start date before the due date)")
	fs.BoolVar(&f.noSpan, "no-span", false, "draw it on its due date only (edit: takes a span back to one day; the start date stays)")
	fs.StringVar(&f.part, "part", "", "the part of the day: morning, afternoon, evening or none")
	fs.StringVar(&f.energy, "energy", "", "the energy the task asks for: deep, medium, low, minimal (edit: `none` clears)")
	fs.StringVar(&f.sector, "sector", "", "the time sector: this-week, next-week, this-month, next-month, this-quarter, next-quarter or a period such as 2026-W45 (edit: `none` clears)")
	fs.Var(&f.blockedBy, "blocked-by", "a task this one waits for, id or unique id prefix (repeatable; edit replaces the list)")
	fs.StringVar(&f.location, "location", "", "a saved location's name or id, or lat,lon (edit: `none` clears)")
}

// planDate reads a --deadline or --start word like --due.
func planDate(name, word string, now time.Time) (string, error) {
	d, err := resolveDate(word, now)
	if err != nil {
		return "", usageErr("invalid --%s %q: use YYYY-MM-DD, today, tomorrow or a weekday name%s", name, word, map[bool]string{true: ", or someday"}[name == "start"])
	}
	return d, nil
}

// validateLocal checks the words before any request.
func (f *planningFlags) validateLocal(set map[string]bool, now time.Time, edit bool) error {
	none := func(v string) bool { return strings.EqualFold(v, "none") }
	for _, name := range []string{"deadline", "start", "location"} {
		v := map[string]string{"deadline": f.deadline, "start": f.start, "location": f.location}[name]
		if set[name] && none(v) && !edit {
			return usageErr("--%s none only makes sense with `ot edit`", name)
		}
	}
	if set["deadline"] && !none(f.deadline) {
		if _, err := planDate("deadline", f.deadline, now); err != nil {
			return err
		}
	}
	if set["start"] && !none(f.start) && !strings.EqualFold(f.start, "someday") {
		if _, err := planDate("start", f.start, now); err != nil {
			return err
		}
	}
	if _, ok := daypart.Parse(f.part); set["part"] && (!ok || strings.TrimSpace(f.part) == "") {
		return usageErr("invalid --part %q: use morning, afternoon, evening or none", f.part)
	}
	if set["span"] && set["no-span"] {
		return usageErr("--span and --no-span cannot be used together")
	}
	if set["energy"] {
		e := strings.ToLower(strings.TrimSpace(f.energy))
		if e != "deep" && e != "medium" && e != "low" && e != "minimal" && e != "none" {
			return usageErr("invalid --energy %q: use deep, medium, low, minimal or none", f.energy)
		}
	}
	if set["sector"] {
		if _, err := sectorWord(f.sector, now, edit); err != nil {
			return err
		}
	}
	if set["location"] && !none(f.location) && strings.TrimSpace(f.location) == "" {
		return usageErr("--location needs a saved location's name or id, lat,lon or none")
	}
	if _, ok, err := parseLatLon(f.location); set["location"] && ok && err != nil {
		return err
	}
	return nil
}

func (f *planningFlags) any(set map[string]bool) bool {
	return set["deadline"] || set["start"] || set["evening"] || set["span"] || set["no-span"] || set["part"] || set["energy"] || set["sector"] || set["blocked-by"] || set["location"]
}

// sectorWord resolves a --sector value (OpenSpec change time-sectors, D9): a
// relative word on today's local date with Monday weeks (a profile has no week
// start), an absolute period, or none ("", only with edit for --sector and
// always for the list filter, which passes edit true). "carried" is the list
// filter's own word and is returned as is when allowCarried.
func sectorWord(v string, now time.Time, edit bool, allowCarried ...bool) (string, error) {
	w := strings.TrimSpace(v)
	switch {
	case strings.EqualFold(w, "none") && edit:
		return "", nil
	case strings.EqualFold(w, "carried") && len(allowCarried) > 0 && allowCarried[0]:
		return "carried", nil
	case sector.Valid(strings.ToUpper(w)):
		return strings.ToUpper(w), nil
	}
	if s := sector.Resolve(w, localDate(now), 1); s != "" {
		return s, nil
	}
	return "", usageErr("invalid --sector %q: use this-week, next-week, this-month, next-month, this-quarter, next-quarter, a period such as 2026-W45, 2026-11 or 2026-Q4%s", v, map[bool]string{true: ", or none"}[edit])
}

// sectorLabel is what the DUE cell adds for a task with a sector and no due
// date (time-sectors D9): the relative name, "from <period>" when carried
// over, else the period.
func sectorLabel(t task, today string) string {
	if t.Due != nil || !sector.Valid(t.Sector) {
		return ""
	}
	if sector.Carried(t.Sector, today, 1) {
		return "from " + t.Sector
	}
	if w := sector.Relative(t.Sector, today, 1); w != "" {
		return strings.ReplaceAll(w, "-", " ")
	}
	return t.Sector
}

// parseLatLon reads "lat,lon"; ok is false when v does not look like a pair.
func parseLatLon(v string) (map[string]any, bool, error) {
	a, b, found := strings.Cut(strings.TrimSpace(v), ",")
	if !found {
		return nil, false, nil
	}
	lat, err1 := strconv.ParseFloat(strings.TrimSpace(a), 64)
	lon, err2 := strconv.ParseFloat(strings.TrimSpace(b), 64)
	if err1 != nil || err2 != nil {
		return nil, false, nil
	}
	if lat < -90 || lat > 90 || lon < -180 || lon > 180 {
		return nil, true, usageErr("--location %q: latitude must be -90 to 90 and longitude -180 to 180", v)
	}
	return map[string]any{"lat": lat, "lon": lon}, true, nil
}

// fill puts the planning fields into an add body or an edit patch. tasks
// lazily loads the account's tasks for --blocked-by.
func (f *planningFlags) fill(ctx context.Context, a *App, c *client, set map[string]bool, out map[string]any, tasks func() ([]task, error)) error {
	none := func(v string) bool { return strings.EqualFold(v, "none") }
	now := a.Now()
	if set["deadline"] {
		if none(f.deadline) {
			out["deadline"] = nil
		} else {
			out["deadline"], _ = planDate("deadline", f.deadline, now)
		}
	}
	if set["start"] {
		switch {
		case none(f.start):
			out["start"] = nil
		case strings.EqualFold(f.start, "someday"):
			out["start"] = "someday"
		default:
			out["start"], _ = planDate("start", f.start, now)
		}
	}
	if set["evening"] {
		out["evening"] = f.evening
	}
	if set["span"] || set["no-span"] {
		out["span"] = f.span && !f.noSpan
	}
	// --energy none clears the energy (task-energy D7).
	if set["energy"] {
		if e := strings.ToLower(strings.TrimSpace(f.energy)); e == "none" {
			out["energy"] = nil
		} else {
			out["energy"] = e
		}
	}
	// --sector none clears the sector (time-sectors D9); written as sent, like --start.
	if set["sector"] {
		s, _ := sectorWord(f.sector, now, true)
		if s == "" {
			out["sector"] = nil
		} else {
			out["sector"] = s
		}
	}
	// --part writes both fields, paired (day-parts D2); it wins over --evening.
	if set["part"] {
		p, _ := daypart.Parse(f.part)
		for k, v := range daypart.Fields(p) {
			out[k] = v
		}
	}
	if set["blocked-by"] {
		all, err := tasks()
		if err != nil {
			return err
		}
		ids := []string{}
		for _, ref := range f.blockedBy {
			if strings.EqualFold(ref, "none") || ref == "" {
				continue
			}
			t, err := resolveTask(all, ref)
			if err != nil {
				return &exitError{code: ExitServer, jsonCode: "not_found", msg: "--blocked-by: " + err.Error()}
			}
			ids = append(ids, t.ID)
		}
		out["blocked_by"] = ids
	}
	if set["location"] {
		loc, err := f.locationValue(ctx, c)
		if err != nil {
			return err
		}
		out["location"] = loc
	}
	return nil
}

// locationValue is --location as sent: nil, coordinates, or a link to a saved
// location with its current values.
func (f *planningFlags) locationValue(ctx context.Context, c *client) (any, error) {
	if strings.EqualFold(f.location, "none") {
		return nil, nil
	}
	if v, ok, err := parseLatLon(f.location); ok {
		return v, err
	}
	var out struct {
		Places []struct {
			ID      string `json:"id"`
			Name    string `json:"name"`
			Address string `json:"address"`
			Geo     *struct {
				Lat float64 `json:"lat"`
				Lon float64 `json:"lon"`
			} `json:"geo"`
		} `json:"places"`
	}
	if err := c.getJSON(ctx, "/places", &out); err != nil {
		return nil, err
	}
	ref := strings.TrimSpace(f.location)
	var match []int
	for i, p := range out.Places {
		if p.ID == ref {
			match = []int{i}
			break
		}
		if strings.EqualFold(p.Name, ref) {
			match = append(match, i)
		}
	}
	switch len(match) {
	case 0:
		return nil, &exitError{code: ExitServer, jsonCode: "not_found", msg: fmt.Sprintf("--location: no saved location %q", ref)}
	case 1:
	default:
		return nil, &exitError{code: ExitServer, jsonCode: "ambiguous", msg: fmt.Sprintf("--location: %d saved locations are named %q; use the id", len(match), ref)}
	}
	p := out.Places[match[0]]
	v := map[string]any{"place_id": p.ID}
	if p.Name != "" {
		v["name"] = p.Name
	}
	if p.Address != "" {
		v["address"] = p.Address
	}
	if p.Geo != nil {
		v["lat"], v["lon"] = p.Geo.Lat, p.Geo.Lon
	}
	return v, nil
}

// ---- list ----

// planningView reports the --someday, --anytime, --blocked and --available filter chosen ("" for none).
func (o *listOptions) planningView() (string, error) {
	var on []string
	for name, set := range map[string]bool{"someday": o.someday, "anytime": o.anytime, "blocked": o.blocked, "available": o.available} {
		if set {
			on = append(on, name)
		}
	}
	switch len(on) {
	case 0:
		return "", nil
	case 1:
		if o.inbox || o.today || o.upcoming || o.completed || o.all || o.ranged() {
			return "", usageErr("--%s combines only with --project and --limit", on[0])
		}
		return on[0], nil
	}
	return "", usageErr("choose one of --someday, --anytime, --blocked, --available")
}

func plannedOf(t task) inbox.Planned {
	p := inbox.Planned{HasDue: t.Due != nil, HasDeadline: t.Deadline != nil && *t.Deadline != "",
		Completed: t.CompletedAt != nil, Deleted: t.DeletedAt != nil, Sector: t.Sector}
	if t.Start != nil {
		p.Start = *t.Start
	}
	return p
}

// blockedRule reports whether a task waits for an open, live task.
func blockedRule(all []task) func(task) bool {
	open := make(map[string]bool, len(all))
	for _, t := range all {
		open[t.ID] = t.CompletedAt == nil && t.DeletedAt == nil
	}
	return func(t task) bool {
		for _, id := range t.BlockedBy {
			if open[id] {
				return true
			}
		}
		return false
	}
}

// availableRule reports whether a task can be done now (OpenSpec change
// project-flow-modes): the shared rule of internal/flow over the account's rows.
func availableRule(all []task, projects []project, sections []json.RawMessage, today string) func(task) bool {
	in := flow.Input{Today: today}
	for _, p := range projects {
		in.Projects = append(in.Projects, flow.Project{ID: p.ID, FlowMode: p.FlowMode})
	}
	for _, raw := range sections {
		var row flow.Row
		if json.Unmarshal(raw, &row) == nil {
			in.Sections = append(in.Sections, flow.SectionOf(row))
		}
	}
	for _, t := range all {
		var row flow.Row
		if json.Unmarshal(t.Raw, &row) == nil {
			in.Tasks = append(in.Tasks, flow.TaskOf(row))
		}
	}
	states := flow.Compute(in)
	return func(t task) bool { return states.Available(t.ID) }
}

// filterSector keeps the tasks of one time sector, or the carried-over ones
// (time-sectors D9).
func filterSector(tasks []task, want, today string) []task {
	out := tasks[:0]
	for _, t := range tasks {
		if t.Sector == want || (want == "carried" && sector.Carried(t.Sector, today, 1)) {
			out = append(out, t)
		}
	}
	return out
}

// outOfAnytimeRule reports the projects Anytime leaves out (OpenSpec change
// keep-project-out-of-anytime); none when the list names a project.
func outOfAnytimeRule(projects []project, selected *project) func(projectID string) bool {
	if selected != nil {
		return func(string) bool { return false }
	}
	live := make(map[string]inbox.Project, len(projects))
	for _, p := range projects {
		if p.DeletedAt != nil {
			continue
		}
		row := inbox.Project{Out: p.OutOfAnytime}
		if p.ParentID != nil {
			row.ParentID = *p.ParentID
		}
		live[p.ID] = row
	}
	return func(id string) bool { return inbox.OutOfAnytime(id, live) }
}

// filterPlanning keeps the tasks of one planning filter; available is needed only for
// "available", outOfAnytime only for "anytime".
func filterPlanning(tasks, all []task, which string, available func(task) bool, outOfAnytime func(projectID string) bool) []task {
	blocked := blockedRule(all)
	byID := make(map[string]task, len(all))
	for _, t := range all {
		byID[t.ID] = t
	}
	// A subtask follows its parent in Anytime (anytime-follows-parent).
	above := func(id string) (inbox.Above, bool) {
		t, ok := byID[id]
		if !ok {
			return inbox.Above{}, false
		}
		a := inbox.Above{Planned: plannedOf(t), Blocked: t.CompletedAt == nil && blocked(t)}
		if t.ParentID != nil {
			a.ParentID = *t.ParentID
		}
		return a, true
	}
	out := tasks[:0]
	for _, t := range tasks {
		keep := false
		switch which {
		case "someday":
			keep = inbox.Someday(plannedOf(t))
		case "anytime":
			keep = inbox.Anytime(plannedOf(t)) && (t.ProjectID == nil || !outOfAnytime(*t.ProjectID)) && (t.ParentID == nil || !inbox.HeldBack(*t.ParentID, above))
		case "blocked":
			keep = t.CompletedAt == nil && blocked(t)
		case "available":
			keep = available(t)
		}
		if keep {
			out = append(out, t)
		}
	}
	return out
}

// deadlineCell is the BY column: the deadline, marked overdue once it has passed.
func deadlineCell(t task, today string) cell {
	if t.Deadline == nil || *t.Deadline == "" {
		return plain("")
	}
	if *t.Deadline < today && t.CompletedAt == nil {
		return cell{text: *t.Deadline + " overdue", style: styleRed}
	}
	return plain(*t.Deadline)
}

// spanRange is a span's days (multi-day-tasks), "3–5 Nov", "30 Oct – 2 Nov"
// or "30 Dec 2026 – 2 Jan 2027"; "" for a task that is not drawn as a span
// (the flag without a date start before the due date).
func spanRange(t task) string {
	if !t.Span || t.Start == nil || t.Due == nil {
		return ""
	}
	a, err1 := time.Parse(time.DateOnly, *t.Start)
	b, err2 := time.Parse(time.DateOnly, t.Due.Date)
	if err1 != nil || err2 != nil || !a.Before(b) {
		return ""
	}
	switch {
	case a.Year() != b.Year():
		return a.Format("2 Jan 2006") + " – " + b.Format("2 Jan 2006")
	case a.Month() != b.Month():
		return a.Format("2 Jan") + " – " + b.Format("2 Jan")
	}
	return a.Format("2") + "–" + b.Format("2 Jan")
}

// planningSuffix is what the DUE cell adds: a span's days or (someday),
// starts <date>, evening, waiting.
func planningSuffix(t task, today string, blocked bool) string {
	var parts []string
	if r := spanRange(t); r != "" {
		parts = append(parts, r)
	} else if t.Start != nil {
		switch s := *t.Start; {
		case s == "someday":
			parts = append(parts, "(someday)")
		case s > today:
			parts = append(parts, "starts "+s)
		}
	}
	if s := sectorLabel(t, today); s != "" {
		parts = append(parts, s)
	}
	if t.Evening {
		parts = append(parts, "evening")
	} else if t.DayPart != nil && daypart.Stored(*t.DayPart) {
		parts = append(parts, *t.DayPart)
	}
	if blocked {
		parts = append(parts, "waiting")
	}
	return strings.Join(parts, " ")
}
