package rules

import (
	"cmp"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"math"
	"regexp"
	"slices"
	"strings"
	"time"

	"golang.org/x/text/collate"
	"golang.org/x/text/language"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/filter"
	"github.com/OpenTodoApp/opentodo/internal/ruleval"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/timetrack"
	"github.com/OpenTodoApp/opentodo/internal/urgency"
	"github.com/OpenTodoApp/opentodo/internal/zoned"
)

// A saved view's tasks on the server (OpenSpec change rest-view-tasks): the
// view's query through internal/filter, the evaluator routines use, over the
// rows of the view's workspace, then the view's sort, as runView in
// web/src/lib/views.ts does on a device.

// ErrViewEncrypted is ViewTasks' answer for an end-to-end encrypted account,
// whose queries the server cannot read.
var ErrViewEncrypted = errors.New("the view's query is encrypted")

// ErrViewNoQuery is ViewTasks' answer for a view without a query (a dashboard).
var ErrViewNoQuery = errors.New("the view has no query")

// ViewResult is the tasks a view matches, in its order, and the evaluator's
// warnings (unknown labels, projects, fields and workspaces).
type ViewResult struct {
	Tasks    []opsync.Entity
	Warnings []string
}

// ViewTasks evaluates a list (a saved view or an unsaved query) for uid at now. The rows are read with
// ctx, so a token's workspace limit applies. A query that no longer parses is
// a *filter.SyntaxError.
func ViewTasks(ctx context.Context, db *sql.DB, syncSvc *opsync.Service, now time.Time, uid string, view opsync.Entity) (ViewResult, error) {
	e := &Engine{Sync: syncSvc, db: db, keys: e2ee.NewStore(db), now: func() time.Time { return now }}
	w, err := e.load(ctx, uid)
	if err != nil {
		return ViewResult{}, err
	}
	if w.encrypted {
		return ViewResult{}, ErrViewEncrypted
	}
	// Saved lists without a workspace use the default. A preview without
	// a workspace searches every row the request can read.
	ws := view.String("workspace_id")
	if ws == "" && view.String("id") != "" {
		ws = w.partition().Default
	}
	if ws != "" {
		w = w.inWorkspace(ws)
		if w == nil {
			return ViewResult{}, ErrWorkspaceGone
		}
	}
	query := view.String("query")
	if strings.TrimSpace(query) == "" {
		return ViewResult{}, ErrViewNoQuery
	}
	ast, err := filter.ParseQuery(query)
	if err != nil {
		return ViewResult{}, err
	}
	if ast == nil {
		return ViewResult{}, ErrViewNoQuery
	}
	// Completed tasks: Show reads the query as (query) & (open | completed),
	// unless it names a state itself (views-and-display D4).
	if string(view["show_completed"]) == "true" && !filter.MentionsState(ast) {
		ast = &filter.Node{Kind: filter.KindAnd, Items: []*filter.Node{ast, {Kind: filter.KindOr, Items: []*filter.Node{
			{Kind: filter.KindKeyword, Keyword: "open"}, {Kind: filter.KindKeyword, Keyword: "completed"}}}}}
	}
	st := &runState{e: e, ctx: ctx, w: w, tasks: w.tasks, projects: w.projectRows}
	c, err := st.filterContext()
	if err != nil {
		return ViewResult{}, err
	}
	pred, warnings, err := filter.Compile(ast, c)
	if err != nil {
		return ViewResult{}, err
	}
	// Tasks of archived projects stay out, and so does a graduated habit.
	archived := map[string]bool{}
	for id, p := range w.projectRows {
		if isTrue(p, "archived") && opsync.IsNull(p["deleted_at"]) {
			archived[id] = true
		}
	}
	var out []opsync.Entity
	for _, t := range w.tasks {
		if archived[t.String("project_id")] || !opsync.IsNull(t["habit_graduated_at"]) || !pred(t) {
			continue
		}
		out = append(out, t)
	}
	slices.SortStableFunc(out, e.viewOrder(ctx, w, c, view))
	if warnings == nil {
		warnings = []string{}
	}
	return ViewResult{Tasks: out, Warnings: warnings}, nil
}

// sortRow is what the comparators read of one task, worked out once.
type sortRow struct {
	id, dueDate, dueTime, deadline string
	priority                       int
	position, created              float64
	title                          string
}

func (w *world) sortRowOf(t opsync.Entity) sortRow {
	r := sortRow{id: t.String("id"), deadline: t.String("deadline"), priority: 4, position: t.Number("position"), created: t.Number("created_at"), title: t.String("title")}
	_ = json.Unmarshal(t["priority"], &r.priority)
	if d := zoned.DecodeDue(t["due"]); d != nil {
		r.dueDate, r.dueTime = d.Date, "99:99"
		if d.Time != nil && *d.Time != "" {
			r.dueTime = *d.Time
		}
		if d.TZ != nil && d.Time != nil {
			if zl, err := zoned.Load(*d.TZ); err == nil {
				if at, err := zoned.Instant(d.Date, *d.Time, zl); err == nil {
					r.dueDate, r.dueTime = zoned.Local(at, time.FixedZone("", w.offset*60))
				}
			}
		}
	}
	return r
}

// compareDue: undated last, then the local date and time (untimed after timed).
func compareDue(a, b sortRow) int {
	switch {
	case a.dueDate == "" && b.dueDate == "":
		return 0
	case a.dueDate == "":
		return 1
	case b.dueDate == "":
		return -1
	}
	if c := strings.Compare(a.dueDate, b.dueDate); c != 0 {
		return c
	}
	return strings.Compare(a.dueTime, b.dueTime)
}

// fallback is the ties of every sort: due, priority, position, id.
func fallback(a, b sortRow) int {
	if c := compareDue(a, b); c != 0 {
		return c
	}
	if c := cmp.Compare(a.priority, b.priority); c != 0 {
		return c
	}
	if c := cmp.Compare(a.position, b.position); c != 0 {
		return c
	}
	return strings.Compare(a.id, b.id)
}

// lastWhenMissing orders a present value before a missing one in either direction.
func lastWhenMissing(aHas, bHas bool) int {
	switch {
	case aHas && !bHas:
		return -1
	case !aHas && bHas:
		return 1
	}
	return 0
}

var fieldSortRe = regexp.MustCompile(`^field:(.+)$`)

// viewOrder is the view's comparator, as compareTasks and viewComparator in
// web/src/lib/views.ts: descending reverses the value, ties fall back to due,
// priority, position and id, and undated tasks (or tasks without the sorted
// value) come last in either direction.
func (e *Engine) viewOrder(ctx context.Context, w *world, c filter.Context, view opsync.Entity) func(a, b opsync.Entity) int {
	rows := make(map[string]sortRow, len(w.tasks))
	row := func(t opsync.Entity) sortRow {
		id := t.String("id")
		r, ok := rows[id]
		if !ok {
			r = w.sortRowOf(t)
			rows[id] = r
		}
		return r
	}
	sortBy, dir := view.String("sort_by"), view.String("sort_dir")
	if sortBy == "" {
		sortBy = "due"
	}
	sign := 1
	if dir == "desc" {
		sign = -1
	}
	by := func(cmp func(a, b sortRow) int) func(a, b opsync.Entity) int {
		return func(x, y opsync.Entity) int { return cmp(row(x), row(y)) }
	}
	dueAsc := by(func(a, b sortRow) int {
		if c := compareDue(a, b); c != 0 {
			return c
		}
		return fallback(a, b)
	})
	if m := fieldSortRe.FindStringSubmatch(sortBy); m != nil {
		return e.fieldOrder(c, m[1], sign, row, dueAsc)
	}
	switch sortBy {
	case "due":
		return by(func(a, b sortRow) int {
			if a.dueDate == "" || b.dueDate == "" {
				if c := compareDue(a, b); c != 0 {
					return c
				}
				return fallback(a, b)
			}
			if c := sign * compareDue(a, b); c != 0 {
				return c
			}
			return fallback(a, b)
		})
	case "priority":
		// Priority 1 is the highest: ascending lists p4 first.
		return by(func(a, b sortRow) int {
			if c := sign * cmp.Compare(b.priority, a.priority); c != 0 {
				return c
			}
			return fallback(a, b)
		})
	case "position":
		// The view's manual order, then the other tasks by position; descending reverses it.
		rank := map[string]int{}
		var order []string
		if json.Unmarshal(view["manual_order"], &order) == nil {
			for _, id := range order {
				if _, seen := rank[id]; !seen {
					rank[id] = len(rank)
				}
			}
		}
		asc := func(a, b sortRow) int {
			ra, aok := rank[a.id]
			rb, bok := rank[b.id]
			switch {
			case aok && bok:
				return cmp.Compare(ra, rb)
			case aok:
				return -1
			case bok:
				return 1
			}
			if c := cmp.Compare(a.position, b.position); c != 0 {
				return c
			}
			if c := compareDue(a, b); c != 0 {
				return c
			}
			if c := cmp.Compare(a.priority, b.priority); c != 0 {
				return c
			}
			return strings.Compare(a.id, b.id)
		}
		return by(func(a, b sortRow) int { return sign * asc(a, b) })
	case "created":
		return by(func(a, b sortRow) int {
			if c := sign * cmp.Compare(a.created, b.created); c != 0 {
				return c
			}
			return fallback(a, b)
		})
	case "title":
		col := collate.New(language.Und, collate.IgnoreCase, collate.IgnoreDiacritics, collate.IgnoreWidth)
		return by(func(a, b sortRow) int {
			if c := sign * col.CompareString(a.title, b.title); c != 0 {
				return c
			}
			return fallback(a, b)
		})
	case "deadline":
		return by(func(a, b sortRow) int {
			if a.deadline == "" || b.deadline == "" {
				if c := lastWhenMissing(a.deadline != "", b.deadline != ""); c != 0 {
					return c
				}
				return fallback(a, b)
			}
			if c := sign * strings.Compare(a.deadline, b.deadline); c != 0 {
				return c
			}
			return fallback(a, b)
		})
	case "urgency":
		score := e.urgencyScores(ctx, w)
		return func(x, y opsync.Entity) int {
			a, b := row(x), row(y)
			sa, aok := score[a.id]
			sb, bok := score[b.id]
			if !aok || !bok {
				if c := lastWhenMissing(aok, bok); c != 0 {
					return c
				}
				return fallback(a, b)
			}
			// Ascending is the most urgent first (urgency-sort D1).
			if c := sign * cmp.Compare(sb, sa); c != 0 {
				return c
			}
			return fallback(a, b)
		}
	}
	return dueAsc
}

// fieldOrder sorts by a custom field (field:<id>): each task's value of the
// field of that name, numbers before dates before text, tasks without a value
// last; a missing field, or one that is not a number or a date, sorts by due.
func (e *Engine) fieldOrder(c filter.Context, id string, sign int, row func(opsync.Entity) sortRow, dueAsc func(a, b opsync.Entity) int) func(a, b opsync.Entity) int {
	var selected filter.Row
	for _, f := range c.Fields {
		if opsync.IsNull(f["deleted_at"]) && opsync.StringOf(f["id"]) == id {
			selected = f
		}
	}
	if selected == nil {
		return dueAsc
	}
	if t := opsync.StringOf(selected["type"]); t != "number" && t != "date" {
		return dueAsc
	}
	name := strings.ToLower(strings.TrimSpace(opsync.StringOf(selected["name"])))
	// The definitions of that name, by project ("" for a workspace or global field).
	defs := map[string][]filter.Row{}
	for _, f := range c.Fields {
		if opsync.IsNull(f["deleted_at"]) && strings.ToLower(strings.TrimSpace(opsync.StringOf(f["name"]))) == name {
			p := opsync.StringOf(f["project_id"])
			defs[p] = append(defs[p], f)
		}
	}
	type value struct {
		rank int
		num  float64
		text string
	}
	valueOf := func(t opsync.Entity) (value, bool) {
		cands := append(slices.Clone(defs[t.String("project_id")]), defs[""]...)
		for _, def := range cands {
			raw, ok := t["fields."+opsync.StringOf(def["id"])]
			if !ok || opsync.IsNull(raw) {
				continue
			}
			switch opsync.StringOf(def["type"]) {
			case "number":
				var n float64
				if json.Unmarshal(raw, &n) == nil && !math.IsInf(n, 0) && !math.IsNaN(n) {
					return value{rank: 0, num: n}, true
				}
			case "date":
				var s string
				if json.Unmarshal(raw, &s) == nil {
					if _, err := time.Parse("2006-01-02", s); err == nil {
						return value{rank: 1, text: s}, true
					}
				}
			case "text":
				var s string
				if json.Unmarshal(raw, &s) == nil && s != "" {
					return value{rank: 2, text: s}, true
				}
			}
			return value{}, false
		}
		return value{}, false
	}
	return func(x, y opsync.Entity) int {
		a, b := row(x), row(y)
		av, aok := valueOf(x)
		bv, bok := valueOf(y)
		if !aok || !bok {
			if c := lastWhenMissing(aok, bok); c != 0 {
				return c
			}
			return fallback(a, b)
		}
		if av.rank != bv.rank {
			return cmp.Compare(av.rank, bv.rank)
		}
		order := cmp.Compare(av.num, bv.num)
		if av.rank != 0 {
			order = strings.Compare(av.text, bv.text)
		}
		if c := sign * order; c != 0 {
			return c
		}
		return fallback(a, b)
	}
}

// urgencyScores is the urgency score of each open task of the world
// (internal/urgency, the score list_tasks and `ot list` use).
func (e *Engine) urgencyScores(ctx context.Context, w *world) map[string]float64 {
	loc := time.FixedZone("", w.offset*60)
	uc := urgency.Context{Today: w.today, Loc: loc, DayStart: ruleval.DayStartMinutes(w.dayStart)}
	running := ""
	if rows, err := e.Sync.List(ctx, w.uid, "time_entry", false); err == nil {
		entries := make([]timetrack.Entry, 0, len(rows))
		for _, r := range rows {
			entries = append(entries, timetrack.FromRow(r))
		}
		if r := timetrack.Running(entries, w.uid); r != nil {
			running = r.TaskID
		}
	}
	tasks := make([]urgency.Task, 0, len(w.tasks))
	for _, t := range w.tasks {
		tasks = append(tasks, urgencyTaskOf(t))
	}
	g := urgency.NewGraph(tasks)
	out := make(map[string]float64, len(tasks))
	for _, ut := range tasks {
		c := uc
		c.Blocks, c.Blocked, c.Timer = g.Blocks(ut.ID), g.Blocked(ut), running != "" && running == ut.ID
		if res, ok := urgency.Score(ut, c); ok {
			out[ut.ID] = res.Score
		}
	}
	return out
}

func urgencyTaskOf(t opsync.Entity) urgency.Task {
	ut := urgency.Task{ID: t.String("id"), Priority: 4, Due: zoned.DecodeDue(t["due"]), Deadline: t.String("deadline"), Start: t.String("start"),
		CreatedAt: int64(t.Number("created_at")), Completed: !opsync.IsNull(t["completed_at"]), Deleted: !opsync.IsNull(t["deleted_at"]), BlockedBy: listOf(t["blocked_by"])}
	_ = json.Unmarshal(t["priority"], &ut.Priority)
	return ut
}
