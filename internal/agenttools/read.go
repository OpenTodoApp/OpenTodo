package agenttools

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/flow"
	"github.com/OpenTodoApp/opentodo/internal/habits"
	"github.com/OpenTodoApp/opentodo/internal/inbox"
	"github.com/OpenTodoApp/opentodo/internal/sector"
	"slices"
	"sort"
	"strings"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/zoned"
)

// ---- read tools (always offered) ----
//
// The five read tools of the archived `mcp-server` change, moved here without
// changing their definitions: TestToolsListReadOnlyUnchanged pins tools/list
// byte for byte.

func annotations(title string) map[string]any {
	return map[string]any{"title": title, "readOnlyHint": true, "destructiveHint": false, "idempotentHint": true, "openWorldHint": false}
}

func object(required []string, props map[string]any) map[string]any {
	s := map[string]any{"type": "object", "properties": props, "additionalProperties": false}
	if len(required) > 0 {
		s["required"] = required
	}
	return s
}

var (
	timezoneProp = map[string]any{"type": "string", "description": "IANA time zone used to decide what is today, overdue or upcoming, e.g. \"Europe/Rome\". Default: UTC. Due dates are floating, so pass the user's zone."}
	limitProp    = map[string]any{"type": "integer", "minimum": 1, "maximum": MaxItems, "description": "Maximum number of tasks to return (default and maximum 200)."}
	cursorProp   = map[string]any{"type": "string", "description": "next_cursor from a previous result, to get the following page."}
	completedArg = map[string]any{"type": "boolean", "default": false, "description": "Also return completed tasks."}
)

func readDef(name, title, desc string, schema map[string]any) func(Caller) Definition {
	return func(Caller) Definition {
		return Definition{Name: name, Title: title, Description: desc, InputSchema: schema, Annotations: annotations(title), Kind: KindRead}
	}
}

func init() {
	register(tool{
		def: readDef("list_projects", "List projects",
			"List the user's projects (their own and shared ones they are a member of) with the number of open tasks in each and their sections (board columns) in order. Archived projects are left out unless include_archived is true.",
			object(nil, map[string]any{
				"include_archived": map[string]any{"type": "boolean", "default": false, "description": "Also return archived projects."},
				"workspace":        workspaceProp,
			})),
		read: (*Registry).listProjects,
	})
	register(tool{
		def: readDef("list_tasks", "List tasks",
			"List tasks with filters. view: all (default), inbox (open tasks without a project that are not scheduled: no do-on date, start date or Someday), today (open tasks due today or overdue, overdue first), upcoming (open tasks due after today), someday (open tasks parked in Someday), anytime (open tasks with no do-on date, deadline or start), completed (finished tasks, newest first; done is an alias), unfinished (open tasks past their deadline), in-progress (every other open task) or overdue (open tasks whose do-on date is before today). blocked: true lists only tasks waiting for an open task, false only the others. available: true lists only tasks that can be done now (open, not blocked, not waiting for an earlier step of a sequential project or section, neither in Someday nor starting later), false only the others. "+
				"assignee filters by a person (account id, email, name or me); label accepts one label or an array, and a task must carry every label named. Tasks of archived projects are left out unless project_id names that project. Results are paged: pass next_cursor back as cursor.",
			object(nil, map[string]any{
				"view":              map[string]any{"type": "string", "enum": []string{"all", "inbox", "today", "upcoming", "someday", "anytime", "completed", "done", "unfinished", "in-progress", "overdue"}, "default": "all"},
				"blocked":           map[string]any{"type": "boolean", "description": "true: only tasks waiting for an open task; false: only tasks that are not."},
				"available":         map[string]any{"type": "boolean", "description": "true: only tasks that can be done now; false: only tasks that cannot."},
				"project_id":        map[string]any{"type": "string", "description": "Only tasks of this project (see list_projects)."},
				"workspace":         workspaceProp,
				"assignee":          map[string]any{"type": "string", "description": "Only tasks assigned to this person: account id, email, name or me."},
				"label":             map[string]any{"type": "string", "description": "Only tasks carrying this label (name, case-insensitive, or id; a plural of a label's name finds it: errands for errand). An array is also accepted for several labels."},
				"labels":            map[string]any{"type": "array", "minItems": 1, "maxItems": 50, "items": map[string]any{"type": "string"}, "description": "Only tasks carrying every one of these labels (names, case-insensitive, or ids)."},
				"priority":          map[string]any{"type": "integer", "minimum": 1, "maximum": 4, "description": "Only tasks of this priority: 1 is the highest, 4 the default."},
				"due_from":          map[string]any{"type": "string", "format": "date", "description": "Only tasks due on or after this date (YYYY-MM-DD)."},
				"due_to":            map[string]any{"type": "string", "format": "date", "description": "Only tasks due on or before this date (YYYY-MM-DD)."},
				"sector":            map[string]any{"type": "string", "description": "Only tasks with this time sector: an absolute period (2026-W45, 2026-11 or 2026-Q4), or carried for tasks whose period has ended (evaluated in timezone with weeks from Monday). Relative words like next week are refused."},
				"completed_after":   map[string]any{"type": "string", "description": "Only tasks completed at or after this time: YYYY-MM-DD (start of that day in timezone), an RFC 3339 time or Unix milliseconds. Implies completed tasks only."},
				"completed_before":  map[string]any{"type": "string", "description": "Only tasks completed before this time, in the same forms as completed_after. Implies completed tasks only."},
				"include_completed": completedArg,
				"sort":              map[string]any{"type": "string", "enum": []string{"default", "urgency"}, "default": "default", "description": "default: by do-on date and priority. urgency: the most urgent first by the app's urgency score (due date, deadline, priority, the tasks it blocks, age and a running timer raise it; blocked, deferred and Someday lower it); each task then has urgency and urgency_parts."},
				"timezone":          timezoneProp,
				"limit":             limitProp,
				"cursor":            cursorProp,
			})),
		read: (*Registry).listTasks,
	})
	register(tool{
		def: readDef("get_task", "Get a task",
			"Get one task with its description, project, section, labels, subtasks and comments."+linkDescription,
			object([]string{"id"}, map[string]any{
				"id":       map[string]any{"type": "string", "description": "Task id."},
				"timezone": timezoneProp,
			})),
		readC: (*Registry).getTask,
	})
	register(tool{
		def: readDef("search_tasks", "Search tasks",
			"Find tasks whose title or description contains the query (case-insensitive), or that carry a label named like it (the name holds the query, or the query is the name with a plural s or es: errands finds errand). Open tasks only unless include_completed is true. Paged like list_tasks.",
			object([]string{"query"}, map[string]any{
				"query":             map[string]any{"type": "string", "minLength": 1, "description": "Text to look for."},
				"project_id":        map[string]any{"type": "string", "description": "Only search tasks of this project (see list_projects)."},
				"workspace":         workspaceProp,
				"include_completed": completedArg,
				"timezone":          timezoneProp,
				"limit":             limitProp,
				"cursor":            cursorProp,
			})),
		read: (*Registry).searchTasks,
	})
	register(tool{
		def: readDef("today_summary", "Today summary",
			"One-call overview of the user's day: overdue tasks and tasks due today, both without tasks assigned to someone else, and open task counts for the Inbox (tasks without a project that are not scheduled) and each project. today_limit is the user's Today limit (null when off); each listed task has waiting_for_slot, true when that limit keeps it waiting; a waiting task also has time_sensitive, true when it is due today with a time or its deadline is today, a time-sensitive one time_passed, true once its time is before now, and waiting_time_sensitive lists those ids soonest first (the slots fill by priority, then first come, first served). focus is today's focus, the task ids picked for focus_date (the user's today, counted from their day start) in order; set it with set_today_focus.",
			object(nil, map[string]any{
				"timezone": timezoneProp,
			})),
		read: (*Registry).todaySummary,
	})
	register(tool{
		def: readDef("list_members", "List project members",
			"List the people who can be assigned tasks in a project (id, name, email and role), for list_tasks assignee filters and update_tasks assignee values.",
			object([]string{"project_id"}, map[string]any{
				"project_id": map[string]any{"type": "string", "description": "Project id (see list_projects)."},
			})),
		read: (*Registry).listMembers,
	})
	register(tool{
		def: readDef("list_fields", "List fields",
			"List the custom field definitions that apply to a project (or all live custom fields), plus the built-in completion fields release, completion_method and completion_note.",
			object(nil, map[string]any{
				"project_id": map[string]any{"type": "string", "description": "Project id (see list_projects); omit for every live custom field."},
			})),
		read: (*Registry).listFields,
	})
}

// listMembers returns the people of a project's sharing scope. A personal or
// unshared project can assign only its owner (the caller).
func (r *Registry) listMembers(ctx context.Context, userID string, a args) (map[string]any, error) {
	pid, err := a.str("project_id")
	if err != nil {
		return nil, err
	}
	if pid == "" {
		return nil, argErr("project_id: a project id is required (see list_projects)")
	}
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	if _, ok := snap.projects[pid]; !ok {
		return nil, notFound("project", []string{pid})
	}
	type memberOut struct {
		ID    string `json:"id"`
		Name  string `json:"name,omitempty"`
		Email string `json:"email,omitempty"`
		Role  string `json:"role"`
	}
	members := []memberOut{}
	if rows, ok := snap.memberRows[pid]; ok && len(rows) > 0 {
		for _, m := range rows {
			members = append(members, memberOut{ID: m.UserID, Name: m.Name, Email: m.Email, Role: m.Role})
		}
	} else {
		members = append(members, memberOut{ID: userID, Name: snap.people[userID], Role: "owner"})
	}
	return map[string]any{"project_id": pid, "members": members, "server_time": r.serverTime()}, nil
}

// listFields lists custom field definitions (for one project when asked) and
// the built-in completion fields, so an assistant can discover their types.
func (r *Registry) listFields(ctx context.Context, userID string, a args) (map[string]any, error) {
	pid, err := a.str("project_id")
	if err != nil {
		return nil, err
	}
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	fields := []fieldOut{}
	if pid != "" {
		if _, ok := snap.projects[pid]; !ok {
			return nil, notFound("project", []string{pid})
		}
		fields = snap.renderFields(pid)
	} else {
		seen := map[string]bool{}
		for _, def := range snap.allFieldDefs {
			f := fieldOut{ID: str(def, "id"), Type: str(def, "type"), Untrusted: fieldText{Name: str(def, "name")}}
			if seen[f.ID] {
				continue
			}
			seen[f.ID] = true
			if f.Type == "choice" {
				if opts := rawStr(def, "options"); e2ee.IsCiphertext(opts) {
					f.Untrusted.Options = []string{e2ee.Placeholder}
				} else {
					f.Untrusted.Options = opsync.FieldOptions(opts)
				}
			}
			fields = append(fields, f)
		}
	}
	type builtinField struct {
		ID    string `json:"id"`
		Type  string `json:"type"`
		Label string `json:"label"`
	}
	return map[string]any{
		"project_id": pid,
		"fields":     fields,
		"builtin_fields": []builtinField{
			{ID: "release", Type: "boolean", Label: "Release (是否发布)"},
			{ID: "completion_method", Type: "string", Label: "Completion method (完成方式)"},
			{ID: "completion_note", Type: "string", Label: "Completion note (完成说明)"},
		},
		"server_time": r.serverTime(),
	}, nil
}

func (r *Registry) today(loc *time.Location) string {
	d, _ := zoned.Local(r.now(), loc)
	return d
}

// ---- list_projects ----

type nameText struct {
	Name string `json:"name"`
}

// projectText is a project's user-written content: its name and its note
// (OpenSpec project-notes), both untrusted data for an assistant.
type projectText struct {
	Name        string `json:"name"`
	Description string `json:"description"`
	// Workspace is the name of the project's workspace (OpenSpec change workspaces).
	Workspace string `json:"workspace,omitempty"`
}

type projectOut struct {
	ID        string      `json:"id"`
	Untrusted projectText `json:"untrusted_text"`
	// Encrypted marks a project whose name or note is end-to-end encrypted:
	// the server shows the placeholder instead.
	Encrypted bool   `json:"encrypted"`
	Color     string `json:"color,omitempty"`
	Archived  bool   `json:"archived"`
	// FlowMode is how the project's tasks flow: parallel, sequential or area (project-flow-modes).
	FlowMode string `json:"flow_mode"`
	// Status is active or maintenance (project-review-cadence).
	Status string `json:"status"`
	// Reusable and Aisles are the reusable-list mode (reusable-lists): adding an
	// item already there reopens it, and new items go to aisle sections.
	Reusable bool `json:"reusable"`
	Aisles   bool `json:"aisles"`
	// NoNextAction marks a project that needs no next action (loop-next-structure):
	// never stalled or without a next action.
	NoNextAction bool    `json:"no_next_action"`
	ParentID     *string `json:"parent_id,omitempty"`
	Shared       bool    `json:"shared"`
	Role         string  `json:"role,omitempty"`
	OpenCount    int     `json:"open_count"`
	// Fields are the project's live custom field definitions (custom-fields).
	Fields []fieldOut `json:"fields"`
	// WorkspaceID is the project's workspace (OpenSpec change workspaces).
	WorkspaceID string `json:"workspace_id,omitempty"`
	// Sections are the project's live sections in board order (assistant-eval-gaps):
	// list_projects and opentodo://projects carry them, so an assistant can name
	// a board column without another read. Omitted for a project without any.
	Sections []sectionOut `json:"sections,omitempty"`
}

// inboxCount counts the Inbox tasks (internal/inbox): open, no project, not scheduled.
func (snap *snapshot) inboxCount() int {
	n := 0
	inInbox := snap.inboxRule()
	for _, t := range snap.tasks {
		if inInbox(t) && !snap.isKept(t) {
			n++
		}
	}
	return n
}

func (snap *snapshot) openCounts() map[string]int {
	counts := map[string]int{}
	for _, t := range snap.tasks {
		if isOpen(t) && !snap.isKept(t) {
			counts[str(t, "project_id")]++
		}
	}
	return counts
}

func (snap *snapshot) renderProject(p opsync.Entity, counts map[string]int) projectOut {
	id := str(p, "id")
	out := projectOut{ID: id, Untrusted: projectText{Name: str(p, "name"), Description: str(p, "description")}, Color: str(p, "color"),
		Archived: p.Bool("archived"), FlowMode: flow.ProjectFlow(str(p, "flow_mode")), Status: statusOf(str(p, "status")), Reusable: p.Bool("reusable"), Aisles: p.Bool("reusable") && p.Bool("aisles"), NoNextAction: p.Bool("no_next_action"), ParentID: strPtr(p, "parent_id"), OpenCount: counts[id], Fields: snap.renderFields(id),
		Encrypted: e2ee.IsCiphertext(rawStr(p, "name")) || e2ee.IsCiphertext(rawStr(p, "description"))}
	if acc, ok := snap.shared[id]; ok {
		out.Shared, out.Role = true, acc.Role
	}
	if len(snap.workspaces) > 0 {
		out.WorkspaceID = snap.partition().Project(id)
		out.Untrusted.Workspace = snap.workspaceName(out.WorkspaceID)
	}
	return out
}

// projectSections groups the live sections by project, in board order.
func (snap *snapshot) projectSections() map[string][]sectionOut {
	rows := slices.Clone(snap.sectionRows)
	slices.SortStableFunc(rows, func(a, b opsync.Entity) int {
		return cmp.Or(cmp.Compare(a.Number("position"), b.Number("position")), cmp.Compare(a.Number("created_at"), b.Number("created_at")), strings.Compare(a.String("id"), b.String("id")))
	})
	out := map[string][]sectionOut{}
	for _, sec := range rows {
		pid := sec.String("project_id")
		out[pid] = append(out[pid], sectionOut{ID: sec.String("id"), FlowMode: flow.SectionFlow(str(sec, "flow_mode")), Untrusted: nameText{Name: str(sec, "name")}})
	}
	return out
}

func (r *Registry) projectsPayload(snap *snapshot, includeArchived bool, workspace string) map[string]any {
	counts := snap.openCounts()
	sections := snap.projectSections()
	items := []keyed[projectOut]{}
	for _, p := range snap.projList {
		if !includeArchived && p.Bool("archived") {
			continue
		}
		if workspace != "" && snap.partition().Project(str(p, "id")) != workspace {
			continue
		}
		v := snap.renderProject(p, counts)
		v.Sections = sections[v.ID]
		items = append(items, keyed[projectOut]{key: sortableFloat(p.Number("position")) + "|" + sortableFloat(p.Number("created_at")), id: str(p, "id"), v: v})
	}
	list, _, _ := page(items, "", len(items))
	truncated := len(list) > MaxItems
	if truncated {
		list = list[:MaxItems]
	}
	out := map[string]any{"projects": list, "inbox_open_count": snap.inboxCount(), "server_time": r.serverTime()}
	if truncated {
		out["truncated"] = true
	}
	return out
}

func (r *Registry) listProjects(ctx context.Context, userID string, a args) (map[string]any, error) {
	includeArchived, err := a.boolean("include_archived")
	if err != nil {
		return nil, err
	}
	arg, err := a.str("workspace")
	if err != nil {
		return nil, err
	}
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	ws, err := snap.resolveWorkspace("workspace", arg)
	if err != nil {
		return nil, err
	}
	return r.projectsPayload(snap, includeArchived, ws), nil
}

// ---- list_tasks ----

type taskQuery struct {
	view string
	// blocked filters by the derived blocked state when set (agent-planning-fields).
	blocked *bool
	// available filters by the derived available state when set (project-flow-modes).
	available      *bool
	projectID      string
	workspace      string
	assignee       string
	labels         []string
	priority       int
	dueFrom, dueTo string
	// sector is "", a period or "carried" (OpenSpec change time-sectors).
	sector           string
	includeCompleted bool
	// Completion range [completedAfter, completedBefore) in Unix ms; 0 = open end
	// (OpenSpec change completed-date-filters, design D6).
	completedAfter, completedBefore int64
	loc                             *time.Location
	limit                           int
	cursor                          string
	// urgency orders by the urgency score (urgency-sort); scope is read for it.
	urgency bool
	scope   *urgencyScope
}

func parseTaskQuery(a args) (taskQuery, error) {
	var q taskQuery
	var err error
	if q.view, err = a.str("view"); err != nil {
		return q, err
	}
	switch q.view {
	case "":
		q.view = "all"
	case "done":
		q.view = "completed"
	case "all", "inbox", "today", "upcoming", "someday", "anytime", "completed", "unfinished", "in-progress", "overdue":
	default:
		return q, argErr("view: must be one of all, inbox, today, upcoming, someday, anytime, completed, done, unfinished, in-progress, overdue")
	}
	if a.present("blocked") {
		b, err := a.boolean("blocked")
		if err != nil {
			return q, err
		}
		q.blocked = &b
	}
	if a.present("available") {
		b, err := a.boolean("available")
		if err != nil {
			return q, err
		}
		q.available = &b
	}
	if q.projectID, err = a.str("project_id"); err != nil {
		return q, err
	}
	if q.assignee, err = a.str("assignee"); err != nil {
		return q, err
	}
	if raw, ok := a["label"]; ok && string(raw) != "null" {
		var one string
		if json.Unmarshal(raw, &one) == nil {
			if strings.TrimSpace(one) != "" {
				q.labels = []string{strings.TrimSpace(one)}
			}
		} else {
			var many []string
			if json.Unmarshal(raw, &many) != nil {
				return q, argErr("label: must be a string or an array of strings")
			}
			if len(many) > 50 {
				return q, argErr("label: at most 50 labels")
			}
			for _, l := range many {
				l = strings.TrimSpace(l)
				if l == "" {
					return q, argErr("label: names must not be empty")
				}
				q.labels = append(q.labels, l)
			}
		}
	}
	if raw, ok := a["labels"]; ok && string(raw) != "null" {
		var many []string
		if json.Unmarshal(raw, &many) != nil || len(many) == 0 || len(many) > 50 {
			return q, argErr("labels: must be an array of 1 to 50 label names or ids")
		}
		for _, l := range many {
			l = strings.TrimSpace(l)
			if l == "" {
				return q, argErr("labels: names must not be empty")
			}
			q.labels = append(q.labels, l)
		}
	}
	if q.workspace, err = a.str("workspace"); err != nil {
		return q, err
	}
	p, has, err := a.integer("priority")
	if err != nil || (has && (p < 1 || p > 4)) {
		return q, argErr("priority: must be an integer from 1 (highest) to 4")
	}
	q.priority = p
	if q.dueFrom, err = a.date("due_from"); err != nil {
		return q, err
	}
	if q.dueTo, err = a.date("due_to"); err != nil {
		return q, err
	}
	if q.sector, err = a.str("sector"); err != nil {
		return q, err
	}
	if q.sector != "" && q.sector != "carried" && !sector.Valid(q.sector) {
		return q, argErr("sector: must be a period YYYY-Www, YYYY-MM or YYYY-Qn, or carried (absolute, not a word like \"next week\")")
	}
	if q.includeCompleted, err = a.boolean("include_completed"); err != nil {
		return q, err
	}
	if q.loc, err = a.location(); err != nil {
		return q, err
	}
	for _, b := range []struct {
		name string
		dst  *int64
	}{{"completed_after", &q.completedAfter}, {"completed_before", &q.completedBefore}} {
		v, err := a.str(b.name)
		if err != nil {
			return q, err
		}
		if *b.dst, err = ParseCompletionBound(b.name, v, q.loc); err != nil {
			return q, err
		}
	}
	if q.limit, err = a.limit(); err != nil {
		return q, err
	}
	if q.cursor, err = a.str("cursor"); err != nil {
		return q, err
	}
	if q.urgency, err = parseSort(a); err != nil {
		return q, err
	}
	return q, nil
}

// labelIDs resolves a label argument (name, case-insensitive, or id). When no
// label has that name or id, a label whose name the argument is a simple plural
// of is meant ("errands" for "errand", assistant-eval-gaps).
func (snap *snapshot) labelIDs(label string) map[string]bool {
	ids := map[string]bool{}
	for id, name := range snap.labels {
		if id == label || strings.EqualFold(name, label) {
			ids[id] = true
		}
	}
	if len(ids) == 0 {
		for _, l := range snap.labelList {
			if labelFilterMatches(l.String("name"), label) {
				ids[l.String("id")] = true
			}
		}
	}
	return ids
}

// searchLabels are the ids of the labels search_tasks finds for a query.
func searchLabels(labels []opsync.Entity, needle string) map[string]bool {
	ids := map[string]bool{}
	for _, l := range labels {
		if labelSearchMatches(l.String("name"), needle) {
			ids[l.String("id")] = true
		}
	}
	return ids
}

func (r *Registry) queryTasks(snap *snapshot, q taskQuery) (map[string]any, error) {
	today := r.today(q.loc)
	if q.projectID != "" {
		if _, ok := snap.projects[q.projectID]; !ok {
			return nil, argErr("project_id: no such project")
		}
	}
	ws, err := snap.resolveWorkspace("workspace", q.workspace)
	if err != nil {
		return nil, err
	}
	var wantLabels []map[string]bool
	for _, label := range q.labels {
		ids := snap.labelIDs(label)
		if len(ids) == 0 {
			return nil, argErr("label: no such label: " + label)
		}
		wantLabels = append(wantLabels, ids)
	}
	var assigneeIDs map[string]bool
	if who := strings.TrimSpace(q.assignee); who != "" {
		assigneeIDs = snap.assigneeFilterIDs(who, snap.userID)
	}
	items := []keyed[taskOut]{}
	inInbox := snap.inboxRule()
	var flows flow.States
	if q.available != nil {
		flows = snap.flowStates(today)
	}
	for _, t := range snap.tasks {
		pid := str(t, "project_id")
		if q.projectID != "" && pid != q.projectID {
			continue
		}
		if ws != "" && snap.partition().Task(str(t, "id")) != ws {
			continue
		}
		if !snap.listed(t, q.projectID != "") {
			continue
		}
		open := isOpen(t)
		d := taskDue(t)
		var date string
		if d != nil {
			date, _ = localDue(d, q.loc)
		}
		switch q.view {
		case "inbox":
			if !inInbox(t) {
				continue
			}
		case "today":
			if d == nil || date > today || !open {
				continue
			}
		case "upcoming":
			if d == nil || date <= today || !open {
				continue
			}
		case "someday":
			if !inbox.Someday(plannedOf(t)) {
				continue
			}
		case "anytime":
			if !inbox.Anytime(plannedOf(t)) {
				continue
			}
		case "completed":
			if open || string(t["skipped"]) == "true" {
				continue
			}
		case "unfinished":
			deadline := str(t, "deadline")
			if !open || deadline == "" || deadline >= today {
				continue
			}
		case "in-progress":
			deadline := str(t, "deadline")
			if !open || (deadline != "" && deadline < today) {
				continue
			}
		case "overdue":
			if !open || d == nil || date >= today || isTargetHabit(t) {
				continue
			}
		}
		if q.blocked != nil && snap.blockedNow(t) != *q.blocked {
			continue
		}
		if q.available != nil && flows.Available(str(t, "id")) != *q.available {
			continue
		}
		if q.view != "completed" && !open && !q.includeCompleted && q.completedAfter == 0 && q.completedBefore == 0 {
			continue
		}
		// A habit's skipped occurrence record is not a completion (habits D6).
		if (q.completedAfter != 0 || q.completedBefore != 0) && string(t["skipped"]) == "true" {
			continue
		}
		if !InCompletionRange(int64(t.Number("completed_at")), q.completedAfter, q.completedBefore) {
			continue
		}
		if q.priority != 0 && priority(t) != q.priority {
			continue
		}
		if (q.dueFrom != "" || q.dueTo != "") && (d == nil || (q.dueFrom != "" && date < q.dueFrom) || (q.dueTo != "" && date > q.dueTo)) {
			continue
		}
		if len(wantLabels) > 0 {
			ok := true
			for _, want := range wantLabels {
				if !hasAny(stringList(t, "labels"), want) {
					ok = false
					break
				}
			}
			if !ok {
				continue
			}
		}
		if assigneeIDs != nil && !assigneeIDs[str(t, "assignee_id")] {
			continue
		}
		if sec := str(t, "sector"); q.sector != "" && !(sec == q.sector || (q.sector == "carried" && sector.Carried(sec, today, 1))) {
			continue
		}
		out, key := snap.render(t, q.loc, today, false), taskKey(t, q.loc)
		if !out.Encrypted {
			out.Title = str(t, "title")
		}
		if q.scope != nil {
			key = q.scope.score(t, &out, dueKey(t, q.loc))
		}
		items = append(items, keyed[taskOut]{key: key, id: str(t, "id"), v: out})
	}
	list, next, err := page(items, q.cursor, q.limit)
	if err != nil {
		return nil, err
	}
	return map[string]any{"tasks": list, "next_cursor": nullable(next), "timezone": q.loc.String(), "today": today, "server_time": r.serverTime()}, nil
}

func nullable(s string) any {
	if s == "" {
		return nil
	}
	return s
}

func hasAny(list []string, want map[string]bool) bool {
	for _, v := range list {
		if want[v] {
			return true
		}
	}
	return false
}

func (r *Registry) listTasks(ctx context.Context, userID string, a args) (map[string]any, error) {
	q, err := parseTaskQuery(a)
	if err != nil {
		return nil, err
	}
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	if q.urgency {
		if q.scope, err = r.urgencyScope(ctx, userID, snap, q); err != nil {
			return nil, err
		}
	}
	return r.queryTasks(snap, q)
}

// ---- get_task ----

type commentText struct {
	Body   string `json:"body"`
	Author string `json:"author,omitempty"`
}

type commentOut struct {
	ID        string      `json:"id"`
	Untrusted commentText `json:"untrusted_text"`
	ParentID  *string     `json:"parent_id,omitempty"`
	AuthorID  string      `json:"author_id"`
	// AuthorIsYou is false for comments other members wrote (design D9.6).
	AuthorIsYou bool    `json:"author_is_you"`
	CreatedAt   *string `json:"created_at,omitempty"`
	EditedAt    *string `json:"edited_at,omitempty"`
	// Visibility is "public" for a reply the requester of a desk request sees
	// (desk-forms); left out for an internal note or an ordinary comment.
	Visibility string `json:"visibility,omitempty"`
}

type attachmentText struct {
	Name string  `json:"name"`
	Mime *string `json:"mime,omitempty"`
	URL  *string `json:"url,omitempty"`
}

// attachmentOut is the metadata of a file or link on the task or one of the
// listed comments (OpenSpec attachments, design D14); the content is never read.
type attachmentOut struct {
	ID        string         `json:"id"`
	Untrusted attachmentText `json:"untrusted_text"`
	Size      *int64         `json:"size,omitempty"`
	// Uploaded is false for a file whose bytes have not reached the server yet.
	Uploaded  bool    `json:"uploaded"`
	CommentID *string `json:"comment_id,omitempty"`
	CreatedAt *string `json:"created_at,omitempty"`
}

// ErrTaskNotFound is get_task's answer for an id that is unknown, deleted or
// not visible to the user (indistinguishable on purpose).
var ErrTaskNotFound = &ToolError{Message: "task not found"}

// taskDetail is get_task's payload, or ErrTaskNotFound for an id that is
// unknown, deleted or not visible to the user (indistinguishable on purpose).
func (r *Registry) taskDetail(ctx context.Context, userID, id string, loc *time.Location) (map[string]any, error) {
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	var task opsync.Entity
	for _, t := range snap.tasks {
		if str(t, "id") == id {
			task = t
			break
		}
	}
	if task == nil {
		return nil, ErrTaskNotFound
	}
	today := r.today(loc)
	out := snap.render(task, loc, today, true)
	subs := []keyed[taskOut]{}
	for _, t := range snap.tasks {
		if str(t, "parent_id") == id {
			subs = append(subs, keyed[taskOut]{key: sortableFloat(t.Number("position")) + "|" + sortableFloat(t.Number("created_at")), id: str(t, "id"), v: snap.render(t, loc, today, false)})
		}
	}
	subtasks, _, _ := page(subs, "", MaxItems)
	comments := []commentOut{}
	list, err := r.taskComments(ctx, userID, id)
	if errors.Is(err, opsync.ErrNotFound) {
		return nil, ErrTaskNotFound
	}
	if err != nil {
		return nil, err
	}
	for _, c := range list {
		if len(comments) == MaxItems {
			break
		}
		aid := str(c, "author_id")
		name := snap.people[aid]
		comments = append(comments, commentOut{ID: str(c, "id"), ParentID: strPtr(c, "parent_id"), AuthorID: aid, AuthorIsYou: aid == userID,
			Untrusted: commentText{Body: str(c, "body"), Author: name}, CreatedAt: isoTime(c.Number("created_at")), EditedAt: isoTime(c.Number("edited_at")),
			Visibility: str(c, "visibility")})
	}
	shown := map[string]bool{}
	for _, c := range comments {
		shown[c.ID] = true
	}
	attachments := []attachmentOut{}
	all, err := r.list(ctx, userID, "attachment", false)
	if err != nil {
		return nil, err
	}
	for _, a := range all {
		if str(a, "task_id") != id || len(attachments) == MaxItems {
			continue
		}
		cid := strPtr(a, "comment_id")
		if cid != nil && !shown[*cid] {
			continue
		}
		o := attachmentOut{ID: str(a, "id"), CommentID: cid, CreatedAt: isoTime(a.Number("created_at")),
			Untrusted: attachmentText{Name: str(a, "name"), Mime: strPtr(a, "mime"), URL: strPtr(a, "url")}}
		if o.Untrusted.URL == nil {
			size := int64(a.Number("size"))
			o.Size = &size
			o.Uploaded = a.Number("uploaded_at") > 0
		} else {
			o.Uploaded = true
		}
		attachments = append(attachments, o)
	}
	// The caller's own reminders only: reminders are personal (agent-tools-complete D2).
	reminders, err := r.taskReminders(ctx, userID, id)
	if err != nil {
		return nil, err
	}
	return map[string]any{"task": out, "subtasks": subtasks, "comments": comments, "attachments": attachments, "reminders": reminders, "timezone": loc.String(), "today": today, "server_time": r.serverTime()}, nil
}

func (r *Registry) getTask(ctx context.Context, c Caller, a args) (map[string]any, error) {
	id, err := a.str("id")
	if err != nil {
		return nil, err
	}
	if id == "" {
		return nil, argErr("id: the task id is required")
	}
	loc, err := a.location()
	if err != nil {
		return nil, err
	}
	out, err := r.taskDetail(ctx, c.UserID, id, loc)
	if err != nil {
		return nil, err
	}
	return r.withLinks(ctx, c, "task", id, out)
}

// ---- today_summary ----

// assignedToSomeoneElse is the personal views' rule (personal-views-assignee),
// the same as the web app's: a task with an assignee other than the user.
func assignedToSomeoneElse(t opsync.Entity, userID string) bool {
	aid := str(t, "assignee_id")
	return aid != "" && aid != userID
}

type projectCount struct {
	ID        string   `json:"id"`
	Untrusted nameText `json:"untrusted_text"`
	Open      int      `json:"open"`
}

func (r *Registry) todaySummary(ctx context.Context, userID string, a args) (map[string]any, error) {
	loc, err := a.location()
	if err != nil {
		return nil, err
	}
	snap, err := r.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	today := r.today(loc)
	var hopts *habits.Options
	var overdueItems, todayItems []keyed[taskOut]
	var todayRows []opsync.Entity
	inbox := 0
	perProject := map[string]int{}
	inInbox := snap.inboxRule()
	for _, t := range snap.tasks {
		if !isOpen(t) || !snap.listed(t, false) {
			continue
		}
		pid := str(t, "project_id")
		if inInbox(t) {
			inbox++
		} else if pid != "" {
			perProject[pid]++
		}
		d := taskDue(t)
		// Today is a personal view (personal-views-assignee): a task assigned to
		// someone else is theirs, so it is neither listed nor counted here.
		if d == nil || assignedToSomeoneElse(t, userID) {
			continue
		}
		date, _ := localDue(d, loc)
		// A target habit is never late: its series rests on a past day between
		// check-ins (#2948). It is today's while its period's target is open.
		if date < today && isTargetHabit(t) {
			if hopts == nil {
				o, err := r.habitOptions(ctx, userID)
				if err != nil {
					return nil, err
				}
				hopts = &o
			}
			if habits.ComputeWith(str(t, "id"), t, snap.tasks, today, *hopts).Met {
				continue
			}
			date = today
		}
		item := keyed[taskOut]{key: taskKey(t, loc), id: str(t, "id")}
		switch {
		case date < today:
			item.v = snap.render(t, loc, today, false)
			overdueItems = append(overdueItems, item)
			todayRows = append(todayRows, t)
		case date == today:
			item.v = snap.render(t, loc, today, false)
			todayItems = append(todayItems, item)
			todayRows = append(todayRows, t)
		}
	}
	// Today's closed list (today-closed-list): which of these wait for a slot.
	limit, rev := r.todayLimit(ctx, userID)
	_, now := zoned.Local(r.now(), loc)
	waiting, sensitive := snap.waitingForSlot(limit, rev, today, now, loc, todayRows)
	soon := map[string]bool{}
	passed := map[string]bool{}
	soonIDs := []string{}
	for _, s := range sensitive {
		soon[s.ID] = true
		passed[s.ID] = s.Passed
		soonIDs = append(soonIDs, s.ID)
	}
	for _, list := range [][]keyed[taskOut]{overdueItems, todayItems} {
		for i := range list {
			w := waiting[list[i].id]
			list[i].v.WaitingForSlot = &w
			if w {
				ts := soon[list[i].id]
				list[i].v.TimeSensitive = &ts
				if ts {
					p := passed[list[i].id]
					list[i].v.TimePassed = &p
				}
			}
		}
	}
	overdue, _, _ := page(overdueItems, "", MaxItems)
	dueToday, _, _ := page(todayItems, "", MaxItems-len(overdue))
	counts := []projectCount{}
	for _, p := range snap.projList {
		id := str(p, "id")
		if p.Bool("archived") {
			continue
		}
		counts = append(counts, projectCount{ID: id, Untrusted: nameText{Name: str(p, "name")}, Open: perProject[id]})
	}
	sort.SliceStable(counts, func(i, j int) bool { return counts[i].Open > counts[j].Open })
	if len(counts) > MaxItems {
		counts = counts[:MaxItems]
	}
	out := map[string]any{
		"timezone": loc.String(), "today": today,
		"overdue": overdue, "due_today": dueToday,
		"today_limit": nullableInt(limit),
		// The waiting tasks with a time today, soonest first (today-waiting-time-sensitive).
		"waiting_time_sensitive": soonIDs,
		"counts": map[string]any{
			"overdue": len(overdueItems), "due_today": len(todayItems), "inbox": inbox, "per_project": counts,
		},
		"server_time": r.serverTime(),
	}
	// Today's focus (mcp-set-today-focus), in the app's order, and the day it
	// is for: the account's logical today, as set_today_focus writes it.
	out["focus"], out["focus_date"] = r.todayFocus(ctx, userID, a, snap)
	if len(overdue) < len(overdueItems) || len(dueToday) < len(todayItems) {
		out["truncated"] = true
	}
	return out, nil
}

// plannedOf is the part of a task the Someday and Anytime rules read.
func plannedOf(t opsync.Entity) inbox.Planned {
	return inbox.Planned{Start: t.String("start"), HasDue: taskDue(t) != nil, HasDeadline: t.String("deadline") != "", Sector: t.String("sector"),
		Completed: !isOpen(t), Deleted: deleted(t)}
}
