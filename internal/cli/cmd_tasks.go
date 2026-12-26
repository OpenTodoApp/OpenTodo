package cli

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"github.com/OpenTodoApp/opentodo/internal/kept"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/inbox"
	"github.com/OpenTodoApp/opentodo/internal/origin"
	"github.com/OpenTodoApp/opentodo/internal/quickadd"
	"github.com/OpenTodoApp/opentodo/internal/recurrence"
)

// stringList is a repeatable string flag.
type stringList []string

func (l *stringList) String() string     { return strings.Join(*l, ",") }
func (l *stringList) Set(v string) error { *l = append(*l, v); return nil }

// ---- list ----

type listOptions struct {
	inbox, today, upcoming, completed, all bool
	someday, anytime, blocked, available   bool
	project                                string
	// parent is --parent (cli-subtasks D5): only the direct subtasks of a task.
	parent string
	limit  int
	// Completion range (OpenSpec change completed-date-filters, design D6).
	completedAfter, completedBefore string
	// todayAll is `ot today --all` (today-closed-list D7): no waiting heading.
	todayAll bool
	// sector is --sector: a relative word, a period or carried (time-sectors).
	sector string
	// sort is --sort: default or urgency (urgency-sort).
	sort string
}

func (o *listOptions) bind(fs *flag.FlagSet) {
	fs.BoolVar(&o.inbox, "inbox", false, "the Inbox: tasks without a project that are not scheduled")
	fs.BoolVar(&o.today, "today", false, "due today or earlier, overdue first")
	fs.BoolVar(&o.upcoming, "upcoming", false, "due after today")
	fs.BoolVar(&o.completed, "completed", false, "completed tasks, most recent first")
	fs.BoolVar(&o.all, "all", false, "open and completed tasks")
	fs.StringVar(&o.project, "project", "", "tasks of one project (name or id)")
	fs.StringVar(&o.parent, "parent", "", "only the direct subtasks of this task (id or unique id prefix)")
	fs.BoolVar(&o.someday, "someday", false, "open tasks parked in Someday")
	fs.BoolVar(&o.anytime, "anytime", false, "open tasks with no due date, deadline or start")
	fs.BoolVar(&o.blocked, "blocked", false, "open tasks waiting for an open task")
	fs.BoolVar(&o.available, "available", false, "open tasks that can be done now (not blocked, not waiting for an earlier step, not in Someday or starting later)")
	fs.IntVar(&o.limit, "limit", 0, "print at most n tasks")
	fs.StringVar(&o.sector, "sector", "", "only tasks with this time sector: a relative word, a period or carried")
	fs.StringVar(&o.sort, "sort", "", "order: default or urgency (most urgent first, with the score)")
	fs.StringVar(&o.completedAfter, "completed-after", "", "only tasks completed at or after: YYYY-MM-DD (local), an RFC 3339 time or Unix ms")
	fs.StringVar(&o.completedBefore, "completed-before", "", "only tasks completed before: YYYY-MM-DD (local), an RFC 3339 time or Unix ms")
}

// completionRange parses --completed-after and --completed-before as Unix ms
// (0 = open end); a date is local midnight in loc.
func (o *listOptions) completionRange(loc *time.Location) (after, before int64, err error) {
	parse := func(flagName, v string) (int64, error) {
		v = strings.TrimSpace(v)
		if v == "" {
			return 0, nil
		}
		if d, err := time.ParseInLocation("2006-01-02", v, loc); err == nil && d.Format("2006-01-02") == v {
			return d.UnixMilli(), nil
		}
		if t, err := time.Parse(time.RFC3339, v); err == nil {
			return t.UnixMilli(), nil
		}
		if ms, err := strconv.ParseInt(v, 10, 64); err == nil && ms > 0 {
			return ms, nil
		}
		return 0, usageErr("--%s: use a date (YYYY-MM-DD), an RFC 3339 time or Unix milliseconds (got %q)", flagName, v)
	}
	if after, err = parse("completed-after", o.completedAfter); err != nil {
		return 0, 0, err
	}
	before, err = parse("completed-before", o.completedBefore)
	return after, before, err
}

func (o *listOptions) ranged() bool { return o.completedAfter != "" || o.completedBefore != "" }

func (o *listOptions) view() (string, error) {
	views := []string{}
	for name, on := range map[string]bool{"inbox": o.inbox, "today": o.today, "upcoming": o.upcoming, "completed": o.completed, "all": o.all, "project": o.project != ""} {
		if on {
			views = append(views, "--"+name)
		}
	}
	sort.Strings(views)
	if o.ranged() {
		// A completion range lists completed tasks, of one project or of all.
		for _, v := range views {
			if v != "--completed" && v != "--project" {
				return "", usageErr("--completed-after and --completed-before list completed tasks; drop %s", v)
			}
		}
		if o.project != "" {
			return "project", nil
		}
		return "completed", nil
	}
	switch len(views) {
	case 0:
		return "open", nil
	case 1:
		return strings.TrimPrefix(views[0], "--"), nil
	case 2:
		// A project is the scope, --completed and --all its state (GitHub issue 3649).
		switch strings.Join(views, " ") {
		case "--completed --project":
			return "project-completed", nil
		case "--all --project":
			return "project-all", nil
		}
	}
	return "", usageErr("choose one of %s", strings.Join(views, ", "))
}

func cmdList(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("list", g)
	var o listOptions
	o.bind(fs)
	pos, err := a.parse(g, fs, "list", args)
	if err != nil {
		return a.helpOr("list", err)
	}
	if len(pos) > 0 {
		return usageErr("list takes no arguments (got %q); did you mean --project %q?", pos[0], pos[0])
	}
	if o.limit < 0 {
		return usageErr("--limit must be zero or positive")
	}
	if _, _, err := o.completionRange(a.Now().Location()); err != nil {
		return err
	}
	return runList(a, ctx, g, &o)
}

// viewAlias builds `ot today`, `ot inbox` and `ot upcoming`: the list command with
// the filter preset.
func viewAlias(name string) func(a *App, ctx context.Context, g *globalFlags, args []string) error {
	return func(a *App, ctx context.Context, g *globalFlags, args []string) error {
		fs := a.flagSet(name, g)
		var o listOptions
		if name == "today" {
			fs.BoolVar(&o.todayAll, "all", false, "with a Today limit: every task in one list, without the waiting heading")
		}
		fs.IntVar(&o.limit, "limit", 0, "print at most n tasks")
		fs.StringVar(&o.sort, "sort", "", "order: default or urgency (most urgent first, with the score)")
		pos, err := a.parse(g, fs, name, args)
		if err != nil {
			return a.helpOr(name, err)
		}
		if len(pos) > 0 {
			return usageErr("%s takes no arguments (got %q)", name, pos[0])
		}
		switch name {
		case "today":
			o.today = true
		case "inbox":
			o.inbox = true
		default:
			o.upcoming = true
		}
		return runList(a, ctx, g, &o)
	}
}

func runList(a *App, ctx context.Context, g *globalFlags, o *listOptions) error {
	view, err := o.view()
	if err != nil {
		return err
	}
	byScore, err := sortOrder(o.sort)
	if err != nil {
		return err
	}
	planning, err := o.planningView()
	if err != nil {
		return err
	}
	wantSector := ""
	if strings.TrimSpace(o.sector) != "" {
		if wantSector, err = sectorWord(o.sector, a.Now(), false, true); err != nil {
			return err
		}
	}
	c, t, err := a.connect(g)
	if err != nil {
		return err
	}
	projects, err := c.projects(ctx)
	if err != nil {
		return err
	}
	scope, err := a.scope(ctx, c, g, t)
	if err != nil {
		return err
	}
	var selected *project
	if strings.HasPrefix(view, "project") {
		if selected, err = findProject(projects, o.project); err != nil {
			return err
		}
	}
	all, err := c.tasks(ctx)
	if err != nil {
		return err
	}
	today := localDate(a.Now())
	for i := range all {
		all[i].Due = all[i].Due.inZone(a.Now().Location())
	}
	var tasks []task
	if o.ranged() {
		after, before, err := o.completionRange(a.Now().Location())
		if err != nil {
			return err
		}
		tasks = completedBetween(all, projects, selected, after, before)
	} else if view == "project-completed" {
		tasks = completedBetween(all, projects, selected, 0, 0)
	} else {
		me := ""
		if view == "today" || view == "upcoming" {
			u, err := c.me(ctx)
			if err != nil {
				return err
			}
			me = u.ID
		}
		tasks = filterTasks(all, projects, view, selected, today, me)
	}
	if planning != "" {
		var available func(task) bool
		if planning == "available" {
			var out struct {
				Sections []json.RawMessage `json:"sections"`
			}
			if err := c.getJSON(ctx, "/sections", &out); err != nil {
				return err
			}
			available = availableRule(all, projects, out.Sections, today)
		}
		tasks = filterPlanning(tasks, all, planning, available, today)
	}
	if wantSector != "" {
		tasks = filterSector(tasks, wantSector, today)
	}
	if o.parent != "" {
		if tasks, err = filterParent(tasks, all, o.parent); err != nil {
			return err
		}
	} else {
		// Kept subtasks (keep-open-subtasks D5) are listed only under their parent.
		tasks = withoutKept(tasks, all)
	}
	// One workspace's tasks (workspaces); a named project is shown wherever it is.
	if !strings.HasPrefix(view, "project") {
		tasks = scope.filterTasks(projects, all, tasks)
	}
	// Today's closed list (today-closed-list D7): the slots first, then the waiting tasks.
	// The urgency order replaces the list's own, Today's slots included (urgency-sort).
	var scores map[string]float64
	if byScore {
		scores = byUrgency(tasks, all, today, a.Now().Location(), runningTask(ctx, c))
	}
	var split *todaySplit
	if view == "today" && planning == "" && !o.ranged() && !byScore {
		if split, err = a.todayClosedList(ctx, c, all, projects, tasks, today, a.Now().Format("15:04")); err != nil {
			return err
		}
		tasks = split.ordered(tasks)
	}
	if o.limit > 0 && len(tasks) > o.limit {
		tasks = tasks[:o.limit]
	}
	if g.json {
		raws := make([]json.RawMessage, 0, len(tasks))
		for _, t := range tasks {
			raws = append(raws, withUrgency(split.raw(t), t.ID, scores))
		}
		return a.printRawList(raws)
	}
	if len(tasks) == 0 {
		fmt.Fprintln(a.Stdout, "No tasks.")
		return nil
	}
	if split.heading(o.todayAll) {
		slots, waiting := split.parts(tasks)
		a.renderTasks(slots, projects, all, today)
		fmt.Fprintln(a.Stdout)
		split.printWaiting(a.Stdout, waiting)
		a.renderTasks(waiting, projects, all, today)
		return nil
	}
	rows, titles := listTree(view, byScore, tasks, all)
	a.renderTable(rows, projects, all, today, scores, titles)
	return nil
}

func byPosition(a, b task) bool {
	if a.Position != b.Position {
		return a.Position < b.Position
	}
	return a.CreatedAt < b.CreatedAt
}

func compareDue(a, b *due) int {
	switch {
	case a == nil && b == nil:
		return 0
	case a == nil:
		return 1
	case b == nil:
		return -1
	case a.Date != b.Date:
		return strings.Compare(a.Date, b.Date)
	}
	ta, tb := "99:99", "99:99"
	if a.Time != nil {
		ta = *a.Time
	}
	if b.Time != nil {
		tb = *b.Time
	}
	return strings.Compare(ta, tb)
}

func byDueThenPriority(a, b task) bool {
	if c := compareDue(a.Due, b.Due); c != 0 {
		return c < 0
	}
	if a.Priority != b.Priority {
		return a.Priority < b.Priority
	}
	return byPosition(a, b)
}

// ---- reference resolution ----

// resolveTask matches a full id, then a unique prefix, among the given (non-deleted) tasks.
func resolveTask(all []task, ref string) (*task, error) {
	if ref == "" {
		return nil, usageErr("empty task reference")
	}
	var matches []*task
	for i := range all {
		t := &all[i]
		if t.DeletedAt != nil {
			continue
		}
		if t.ID == ref {
			return t, nil
		}
		if strings.HasPrefix(t.ID, ref) {
			matches = append(matches, t)
		}
	}
	switch len(matches) {
	case 0:
		return nil, usageErr("no task matches %q", ref)
	case 1:
		return matches[0], nil
	}
	lines := make([]string, 0, len(matches))
	for _, m := range matches {
		lines = append(lines, fmt.Sprintf("  %s  %s", m.ID, m.Title))
	}
	return nil, usageErr("%q is ambiguous; it matches %d tasks:\n%s\nUse a longer prefix or the full id.", ref, len(matches), strings.Join(lines, "\n"))
}

// resolveTaskRefs resolves every ref before anything changes, so an ambiguous
// ref aborts the whole command. refOf maps each task id to the ref given.
func resolveTaskRefs(all []task, refs []string) ([]*task, map[string]string, error) {
	out := make([]*task, 0, len(refs))
	refOf := map[string]string{}
	for _, ref := range refs {
		t, err := resolveTask(all, ref)
		if err != nil {
			return nil, nil, err
		}
		if _, seen := refOf[t.ID]; !seen {
			refOf[t.ID] = ref
			out = append(out, t)
		}
	}
	return out, refOf, nil
}

// findProject matches a project by name (case-insensitive), full id or unique id prefix.
func findProject(ps []project, ref string) (*project, error) {
	var byName []*project
	var byPrefix []*project
	for i := range ps {
		p := &ps[i]
		if p.DeletedAt != nil {
			continue
		}
		if p.ID == ref {
			return p, nil
		}
		if strings.EqualFold(p.Name, ref) {
			byName = append(byName, p)
		}
		if strings.HasPrefix(p.ID, ref) {
			byPrefix = append(byPrefix, p)
		}
	}
	if len(byName) == 1 {
		return byName[0], nil
	}
	if len(byName) > 1 {
		return nil, usageErr("%d projects are named %q; use the id (see `ot project list`)", len(byName), ref)
	}
	if len(byPrefix) == 1 {
		return byPrefix[0], nil
	}
	if len(byPrefix) > 1 {
		return nil, usageErr("%q matches several project ids; use a longer prefix", ref)
	}
	names := sortedNames(ps)
	if len(names) == 0 {
		return nil, usageErr("no project %q; there are no projects yet (create one with `ot project add <name>`)", ref)
	}
	return nil, usageErr("no project %q. Available projects: %s", ref, strings.Join(names, ", "))
}

// ---- add / edit ----

type taskFlags struct {
	title, project, dueWord, clock, note string
	priority                             int
	labels                               stringList
	repeat                               string
	// originURL is --origin-url (task-origin): the page or issue the task comes from.
	originURL string
	plan      planningFlags
	// noDefault is --no-default-reminder (default-reminders D6).
	noDefault bool
	// add only (quick-add-recurrence D6)
	remind  stringList
	natural bool
	lang    string
	// links are the URLs a --natural title named (quick-add-links), attached after the task.
	links []string
	// done is --done (today-closed-list D6): log a win, created already completed.
	done bool
	// fresh is --new (reusable-lists D6): never reopen an item of a reusable list.
	fresh bool
	// edit only (chore-rotation D6): the people who take turns, or none.
	rotate   string
	noRotate bool
	// parent is --parent (cli-subtasks): the parent task, or none on edit.
	parent string
	// subtasks is edit's --subtasks (cli-subtasks D3): a new project moves the subtree.
	subtasks bool
}

func (f *taskFlags) bind(fs *flag.FlagSet, edit bool) {
	if edit {
		fs.StringVar(&f.title, "title", "", "new title")
		fs.StringVar(&f.rotate, "rotate", "", "people who take turns on a recurring task in a shared project, in order: names or emails, comma-separated")
		fs.BoolVar(&f.noRotate, "no-rotate", false, "stop taking turns")
		fs.BoolVar(&f.subtasks, "subtasks", false, "when the project changes, move the task's subtasks too")
	}
	fs.StringVar(&f.parent, "parent", "", "parent task: id or unique id prefix (edit: `none` moves to the top level)")
	fs.StringVar(&f.project, "project", "", "project name or id (edit: `none` moves to Inbox)")
	fs.StringVar(&f.dueWord, "due", "", "YYYY-MM-DD, today, tomorrow or a weekday (edit: `none` clears)")
	fs.StringVar(&f.clock, "time", "", "due time HH:MM")
	fs.IntVar(&f.priority, "priority", 0, "1 (highest) to 4 (lowest)")
	fs.Var(&f.labels, "label", "label (repeatable; edit replaces the list)")
	fs.StringVar(&f.note, "note", "", "description")
	fs.StringVar(&f.repeat, "repeat", "", "recurrence rule, e.g. \"every monday\" (edit: `none` clears)")
	fs.StringVar(&f.originURL, "origin-url", "", "http(s) URL the task comes from; GitHub, GitLab, Jira and Linear issues are recognised (edit: `none` clears)")
	f.plan.bind(fs)
	fs.BoolVar(&f.noDefault, "no-default-reminder", false, "add no default reminder when the task gets a due date (--remind also leaves it out)")
	if !edit {
		fs.Var(&f.remind, "remind", "reminder: \"30 min before\", \"at due time\", \"at 9\", \"tomorrow at 9\" (repeatable)")
		fs.BoolVar(&f.natural, "natural", false, "parse the title like the app's quick add (dates, #project, @label, &name, p1, every …, remind me …)")
		fs.StringVar(&f.lang, "lang", "", "languages for --natural and --remind, e.g. de,en (default: the locale, English always)")
		fs.BoolVar(&f.done, "done", false, "log a win: create the task already completed now (refuses --repeat and --remind)")
		fs.BoolVar(&f.fresh, "new", false, "in a reusable list, create a new task even when an item with the same title is there")
	}
}

// validateLocal checks everything that needs no server round trip.
func (f *taskFlags) validateLocal(set map[string]bool) error {
	if set["priority"] && (f.priority < 1 || f.priority > 4) {
		return usageErr("--priority must be 1 (highest) to 4 (lowest), got %d", f.priority)
	}
	if set["time"] && f.clock != "" {
		if err := validClock(f.clock); err != nil {
			return err
		}
	}
	if set["repeat"] && !strings.EqualFold(f.repeat, "none") {
		if _, err := recurrence.Canonicalize(f.repeat); err != nil {
			return usageErr("--repeat: %v", err)
		}
	}
	if set["origin-url"] && !strings.EqualFold(f.originURL, "none") {
		if _, err := origin.FromLink(f.originURL, ""); err != nil {
			return usageErr("--origin-url must be an http or https URL or an app link, got %q", f.originURL)
		}
	}
	return nil
}

// addOrigin puts the --origin-url origin into an `ot add` body.
func (f *taskFlags) addOrigin(set map[string]bool, body map[string]any) error {
	if !set["origin-url"] {
		return nil
	}
	if strings.EqualFold(f.originURL, "none") {
		return usageErr("--origin-url none only makes sense with `ot edit`")
	}
	body["origin"] = f.originValue()
	return nil
}

// originValue is the origin --origin-url sends: derived on this machine through
// internal/origin (nothing is requested from the URL), or nil for `none`.
func (f *taskFlags) originValue() any {
	if strings.EqualFold(f.originURL, "none") {
		return nil
	}
	o, _ := origin.FromLink(f.originURL, "")
	return o
}

// quickLanguages are the --lang languages, else the locale's (LC_ALL,
// LC_MESSAGES, LANG); English is always added by the parser.
func (a *App) quickLanguages(flagValue string) []string {
	if flagValue != "" {
		return strings.Split(flagValue, ",")
	}
	for _, k := range []string{"LC_ALL", "LC_MESSAGES", "LANG"} {
		if v := a.Getenv(k); v != "" && v != "C" && v != "POSIX" {
			return []string{strings.SplitN(v, ".", 2)[0]}
		}
	}
	return nil
}

func (a *App) quickContext(langs []string, projects []project) quickadd.Context {
	now := a.Now()
	var ps []quickadd.Project
	for _, p := range projects {
		ps = append(ps, quickadd.Project{ID: p.ID, Name: p.Name, Archived: p.Archived})
	}
	// The CLI cannot read the user's preferences: weeks start on Monday and
	// numeric dates follow the first language (design D7).
	return quickadd.Context{Today: localDate(now), Now: now.Format("15:04"), Languages: langs, Projects: ps}
}

func visited(fs *flag.FlagSet) map[string]bool {
	set := map[string]bool{}
	fs.Visit(func(fl *flag.Flag) { set[fl.Name] = true })
	return set
}

func cmdAdd(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("add", g)
	var f taskFlags
	f.bind(fs, false)
	key := fs.String("idempotency-key", "", "retry-safe create")
	pos, err := a.parse(g, fs, "add", args)
	if err != nil {
		return a.helpOr("add", err)
	}
	title := strings.TrimSpace(strings.Join(pos, " "))
	if title == "" {
		return usageErr("usage: ot add <title> [flags]")
	}
	set := visited(fs)
	if err := f.validateLocal(set); err != nil {
		return err
	}
	if err := f.plan.validateLocal(set, a.Now(), false); err != nil {
		return err
	}
	// A win does not repeat or remind (today-closed-list D6).
	if f.done && (set["repeat"] || set["remind"]) {
		return usageErr("--done logs a win, which does not repeat or remind; drop --repeat and --remind")
	}
	headers, err := idempotencyHeaders(set["idempotency-key"], *key)
	if err != nil {
		return err
	}
	langs := a.quickLanguages(f.lang)
	var phrases []quickadd.Reminder
	for _, p := range f.remind {
		r, ok := quickadd.ParseReminder(p, a.quickContext(langs, nil))
		if !ok {
			return usageErr("--remind %q: use an offset such as \"30 min before\" or \"at due time\", or a moment such as \"at 9\" or \"tomorrow at 9\"", p)
		}
		phrases = append(phrases, r)
	}
	body := map[string]any{"title": title}
	if set["repeat"] {
		body["recurrence"], _ = recurrence.Canonicalize(f.repeat)
	}
	if set["due"] || set["time"] {
		d := due{}
		if set["due"] {
			if strings.EqualFold(f.dueWord, "none") {
				return usageErr("--due none only makes sense with `ot edit`")
			}
			if d.Date, err = resolveDate(f.dueWord, a.Now()); err != nil {
				return err
			}
		} else {
			d.Date = localDate(a.Now())
		}
		if f.clock != "" {
			d.Time = &f.clock
		}
		body["due"] = d
	}
	if set["priority"] {
		body["priority"] = f.priority
	}
	if set["note"] {
		body["description"] = f.note
	}
	if err := f.addOrigin(set, body); err != nil {
		return err
	}
	c, t, err := a.connect(g)
	if err != nil {
		return err
	}
	labelRefs, spent := []string(f.labels), 0
	if f.natural {
		if labelRefs, phrases, spent, err = a.applyNatural(ctx, c, title, langs, body, set, &f, phrases); err != nil {
			return err
		}
	}
	if f.project != "" && !strings.EqualFold(f.project, "none") {
		projects, err := c.projects(ctx)
		if err != nil {
			return err
		}
		p, err := findProject(projects, f.project)
		if err != nil {
			return err
		}
		body["project_id"] = p.ID
	}
	if len(labelRefs) > 0 {
		ids, err := c.resolveLabels(ctx, labelRefs)
		if err != nil {
			return err
		}
		body["labels"] = ids
	}
	if set["parent"] {
		if err := addParent(ctx, c, f.parent, body); err != nil {
			return err
		}
	}
	// A task without a project goes to the chosen workspace's Inbox (workspaces).
	_, inWorkspace := body["workspace_id"]
	if _, has := body["project_id"]; !has && !inWorkspace && a.workspaceChoice(g, t) != "" {
		s, err := a.scope(ctx, c, g, t)
		if err != nil {
			return err
		}
		if id, ok := s.writeValue(); ok {
			body["workspace_id"] = id
		}
	}
	if err := f.plan.fill(ctx, a, c, set, body, func() ([]task, error) { return c.tasks(ctx) }); err != nil {
		return err
	}
	completeAfter := false
	if f.done {
		// Created completed now in the one request; the server records who completed it.
		// Recurrence and reminder phrases a --natural title held stay out.
		delete(body, "recurrence")
		phrases = nil
		// An agent token may not create a task already completed (GitHub issue 3648):
		// it creates the task open and completes it right after, as `ot done` does.
		if a.agentToken(ctx, c) {
			completeAfter = true
		} else {
			body["completed_at"] = a.Now().UnixMilli()
		}
	}
	if err := markReuse(ctx, c, body, f.fresh || f.done || len(f.links) > 0); err != nil {
		return err
	}
	raw, _, err := c.do(ctx, "POST", "/tasks"+defaultReminderQuery(body, f.noDefault || len(phrases) > 0 || f.done), body, headers)
	if err != nil {
		return err
	}
	var created task
	_ = json.Unmarshal(raw, &created)
	if completeAfter {
		var done map[string]string
		if set["idempotency-key"] {
			done = map[string]string{"Idempotency-Key": *key + ".done"}
		}
		if raw, _, err = c.do(ctx, "PATCH", "/tasks/"+created.ID, map[string]any{"completed_at": a.Now().UnixMilli()}, done); err != nil {
			return err
		}
	}
	waiting, err := a.createReminders(ctx, c, created.ID, body, phrases, set["idempotency-key"], *key)
	if err != nil {
		return err
	}
	if err := a.logSpent(ctx, c, created.ID, spent, set["idempotency-key"], *key); err != nil {
		return err
	}
	if err := attachLinks(ctx, c, created.ID, f.links, f.originURL, set["idempotency-key"], *key); err != nil {
		return err
	}
	if g.json {
		return a.printJSON(json.RawMessage(raw))
	}
	fmt.Fprintln(a.Stdout, created.ID)
	a.reportReused(raw)
	if waiting > 0 {
		fmt.Fprintf(a.Stderr, "%d reminder(s) will fire once the task has a due date\n", waiting)
	}
	return nil
}

// agentToken reports whether this run authenticates with an agent token, learning
// the scope from GET /api/v1/me once per run as the write gate does.
func (a *App) agentToken(ctx context.Context, c *client) bool {
	if a.gate == nil || c.token == "" {
		return false
	}
	if !a.gate.scopeKnown {
		_, cred, err := c.meAuth(ctx)
		if err != nil {
			return false
		}
		a.gate.cred, a.gate.scopeKnown = cred, true
	}
	return a.gate.cred.Scope == "agent"
}

// defaultReminderQuery asks the server to add the account's default reminder
// (default-reminders D6) when the write sets a due date, unless the caller left
// it out with --no-default-reminder or gave its own reminders with --remind.
func defaultReminderQuery(body map[string]any, off bool) string {
	if v, has := body["due"]; off || !has || v == nil {
		return ""
	}
	return "?default_reminder=true"
}

// createReminders posts one reminder per phrase after the task, resolved
// against its due like quick add (design D6). With an idempotency key K the
// n-th reminder sends K.r<n>, so a retry converges to one set. It returns how
// many relative reminders wait for a due date.
func (a *App) createReminders(ctx context.Context, c *client, taskID string, body map[string]any, phrases []quickadd.Reminder, keyed bool, key string) (int, error) {
	if len(phrases) == 0 {
		return 0, nil
	}
	now := a.Now()
	dueDate, dueTime := "", ""
	if d, ok := body["due"].(due); ok {
		dueDate = d.Date
		if d.Time != nil {
			dueTime = *d.Time
		}
	}
	waiting := 0
	for n, p := range phrases {
		res := quickadd.Resolve(p, dueDate, dueTime, localDate(now), now.Format("15:04"))
		rb := map[string]any{"task_id": taskID}
		if res.Relative {
			rb["kind"], rb["offset_minutes"] = "relative", res.OffsetMinutes
			if dueDate == "" {
				waiting++
			}
		} else {
			at, err := time.ParseInLocation("2006-01-02 15:04", res.Date+" "+res.Time, now.Location())
			if err != nil {
				return 0, err
			}
			rb["kind"], rb["fire_at"] = "absolute", at.UnixMilli()
		}
		var headers map[string]string
		if keyed {
			headers = map[string]string{"Idempotency-Key": fmt.Sprintf("%s.r%d", key, n+1)}
		}
		if _, _, err := c.do(ctx, "POST", "/reminders", rb, headers); err != nil {
			if ee, ok := errors.AsType[*exitError](err); ok {
				return 0, &exitError{code: ee.code, jsonCode: ee.jsonCode, envelope: ee.envelope,
					msg: fmt.Sprintf("%s (the task was created: %s; add the reminder in the app or with the API)", ee.msg, taskID)}
			}
			return 0, fmt.Errorf("%w (the task was created: %s)", err, taskID)
		}
	}
	return waiting, nil
}

func cmdEdit(a *App, ctx context.Context, g *globalFlags, args []string) error {
	fs := a.flagSet("edit", g)
	var f taskFlags
	f.bind(fs, true)
	pos, err := a.parse(g, fs, "edit", args)
	if err != nil {
		return a.helpOr("edit", err)
	}
	if len(pos) != 1 {
		return usageErr("usage: ot edit <ref> [flags]")
	}
	set := visited(fs)
	if err := f.validateLocal(set); err != nil {
		return err
	}
	if err := f.plan.validateLocal(set, a.Now(), true); err != nil {
		return err
	}
	patch := map[string]any{}
	if set["title"] {
		if strings.TrimSpace(f.title) == "" {
			return usageErr("--title cannot be empty")
		}
		patch["title"] = f.title
	}
	if set["priority"] {
		patch["priority"] = f.priority
	}
	if set["note"] {
		patch["description"] = f.note
	}
	if set["origin-url"] {
		patch["origin"] = f.originValue()
	}
	if set["repeat"] {
		if strings.EqualFold(f.repeat, "none") || f.repeat == "" {
			patch["recurrence"] = nil
		} else {
			patch["recurrence"], _ = recurrence.Canonicalize(f.repeat)
		}
	}
	clearDue := set["due"] && strings.EqualFold(f.dueWord, "none")
	newDate := ""
	if set["due"] && !clearDue {
		if newDate, err = resolveDate(f.dueWord, a.Now()); err != nil {
			return err
		}
	}
	if set["rotate"] && set["no-rotate"] {
		return usageErr("pass --rotate or --no-rotate, not both")
	}
	if !set["title"] && !set["priority"] && !set["label"] && !set["note"] && !set["due"] && !set["time"] && !set["project"] && !set["repeat"] && !set["origin-url"] && !set["rotate"] && !set["no-rotate"] && !set["parent"] && !f.plan.any(set) {
		return usageErr("nothing to change; pass at least one of --title, --project, --parent, --due, --time, --priority, --label, --note, --repeat, --origin-url, --deadline, --start, --evening, --span, --no-span, --part, --energy, --sector, --blocked-by, --location, --rotate, --no-rotate")
	}
	c, _, err := a.connect(g)
	if err != nil {
		return err
	}
	if set["project"] {
		if strings.EqualFold(f.project, "none") || f.project == "" {
			patch["project_id"] = nil
		} else {
			projects, err := c.projects(ctx)
			if err != nil {
				return err
			}
			p, err := findProject(projects, f.project)
			if err != nil {
				return err
			}
			patch["project_id"] = p.ID
		}
	}
	all, err := c.tasks(ctx)
	if err != nil {
		return err
	}
	t, err := resolveTask(all, pos[0])
	if err != nil {
		return err
	}
	if set["label"] {
		ids, err := c.resolveLabels(ctx, f.labels)
		if err != nil {
			return err
		}
		patch["labels"] = ids
	}
	if err := a.fillRotation(ctx, c, t, set, f.rotate, patch); err != nil {
		return err
	}
	if err := f.plan.fill(ctx, a, c, set, patch, func() ([]task, error) { return all, nil }); err != nil {
		return err
	}
	switch {
	case clearDue:
		patch["due"] = nil
	case set["due"] || set["time"]:
		d := due{}
		if t.Due != nil {
			// A zoned due is edited as shown here and converted back to its zone.
			d = *t.Due.inZone(a.Now().Location())
		}
		if newDate != "" {
			d.Date = newDate
		}
		if set["time"] {
			if f.clock == "" {
				d.Time = nil
			} else {
				d.Time = &f.clock
			}
		}
		if d.Date == "" {
			return usageErr("task %s has no due date; pass --due together with --time", shortID(t.ID))
		}
		patch["due"] = d.rezone(a.Now().Location())
	}
	if set["parent"] {
		if err := editParent(all, t, f.parent, set["project"], patch); err != nil {
			return err
		}
	}
	return a.writeEdit(ctx, c, g, pos[0], t, patch, subtreeMoves(all, t, patch, f.subtasks), f.noDefault, set["rotate"])
}

// writeEdit sends an edit's patch, unless every value is already the current
// one, then moves the subtree for --subtasks (cli-subtasks D3) and prints the result.
func (a *App) writeEdit(ctx context.Context, c *client, g *globalFlags, ref string, t *task, patch map[string]any, moves []task, noDefault, rotated bool) error {
	// Values equal to the current ones send nothing (design D5).
	noop := patchIsNoop(t.Raw, patch)
	if noop && len(moves) == 0 {
		a.target(ref, t.ID, t.Title, "unchanged")
		if g.json {
			return a.printJSON(t.Raw)
		}
		fmt.Fprintf(a.Stdout, "unchanged  %s  %s\n", shortID(t.ID), t.Title)
		return nil
	}
	raw := t.Raw
	if !noop {
		a.target(ref, t.ID, t.Title, "")
		if err := c.patchJSON(ctx, "/tasks/"+t.ID+defaultReminderQuery(patch, noDefault), patch, &raw); err != nil {
			return err
		}
	}
	moved, err := a.moveSubtree(ctx, c, moves, patch["project_id"])
	if err != nil {
		return err
	}
	if g.json {
		return a.printJSON(raw)
	}
	var updated task
	_ = json.Unmarshal(raw, &updated)
	verb := "updated"
	if patch["start"] == "someday" {
		verb = "parked"
	}
	if noop {
		verb = "unchanged"
	}
	fmt.Fprintf(a.Stdout, "%s  %s  %s\n", verb, shortID(updated.ID), updated.Title)
	for _, m := range moved {
		fmt.Fprintf(a.Stdout, "moved  %s  %s\n", shortID(m.ID), m.Title)
	}
	if rotated {
		a.printTurns(ctx, c, a.Stdout, raw)
	}
	return nil
}

// patchIsNoop reports whether every patched field already holds that value.
func patchIsNoop(current json.RawMessage, patch map[string]any) bool {
	var cur map[string]json.RawMessage
	if json.Unmarshal(current, &cur) != nil {
		return false
	}
	for f, v := range patch {
		want, err := json.Marshal(v)
		if err != nil || !sameJSON(cur[f], want) {
			return false
		}
	}
	return true
}

// sameJSON compares two JSON values structurally (a missing value is null).
func sameJSON(a, b json.RawMessage) bool {
	var x, y any
	if len(a) == 0 {
		a = json.RawMessage("null")
	}
	if len(b) == 0 {
		b = json.RawMessage("null")
	}
	if json.Unmarshal(a, &x) != nil || json.Unmarshal(b, &y) != nil {
		return false
	}
	ja, _ := json.Marshal(x)
	jb, _ := json.Marshal(y)
	return string(ja) == string(jb)
}

// withStatus adds the command-line reference and the outcome to an entity
// for done, reopen and rm (schema task_result).
func withStatus(raw json.RawMessage, ref, status string) json.RawMessage {
	var m map[string]json.RawMessage
	if json.Unmarshal(raw, &m) != nil || m == nil {
		m = map[string]json.RawMessage{}
	}
	m["ref"], _ = json.Marshal(ref)
	m["status"], _ = json.Marshal(status)
	return encodeCompact(m)
}

// idempotencyHeaders validates --idempotency-key locally (exit 2) and returns
// the Idempotency-Key header for it.
func idempotencyHeaders(given bool, key string) (map[string]string, error) {
	if !given {
		return nil, nil
	}
	if !validIdempotencyKey(key) {
		return nil, usageErr("--idempotency-key must be 1 to 128 characters of letters, digits and . _ : -")
	}
	return map[string]string{"Idempotency-Key": key}, nil
}

// inboxTask is the part of a task the Inbox rule reads (internal/inbox).
func inboxTask(t task) inbox.Task {
	it := inbox.Task{HasDue: t.Due != nil, Completed: t.CompletedAt != nil, Deleted: t.DeletedAt != nil, Sector: t.Sector}
	if t.ProjectID != nil {
		it.ProjectID = *t.ProjectID
	}
	if t.Start != nil {
		it.Start = *t.Start
	}
	if t.ParentID != nil {
		it.ParentID = *t.ParentID
	}
	return it
}

// inboxRule returns the Inbox rule (internal/inbox, OpenSpec change inbox-means-unplaced)
// over all: open, live, not placed, and no placed parent.
func inboxRule(all []task) func(task) bool {
	byID := make(map[string]task, len(all))
	for _, t := range all {
		byID[t.ID] = t
	}
	parentOf := func(id string) (inbox.Task, bool) {
		p, ok := byID[id]
		if !ok {
			return inbox.Task{}, false
		}
		return inboxTask(p), true
	}
	return func(t task) bool { return inbox.IsTask(inboxTask(t), parentOf) }
}

// withoutKept leaves out the kept subtasks of tasks (internal/kept): open
// under a completed ancestor among all.
func withoutKept(tasks, all []task) []task {
	rows := make([]kept.Task, 0, len(all))
	for _, t := range all {
		parent := ""
		if t.ParentID != nil {
			parent = *t.ParentID
		}
		rows = append(rows, kept.Task{ID: t.ID, ParentID: parent, Completed: t.CompletedAt != nil && *t.CompletedAt != 0, Deleted: t.DeletedAt != nil})
	}
	ids := kept.IDs(rows)
	if len(ids) == 0 {
		return tasks
	}
	out := make([]task, 0, len(tasks))
	for _, t := range tasks {
		if !ids[t.ID] {
			out = append(out, t)
		}
	}
	return out
}
