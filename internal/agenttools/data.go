package agenttools

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"github.com/OpenTodoApp/opentodo/internal/habits"
	"math"
	"slices"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/daypart"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/inbox"
	"github.com/OpenTodoApp/opentodo/internal/origin"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/timetrack"
	"github.com/OpenTodoApp/opentodo/internal/urgency"
	"github.com/OpenTodoApp/opentodo/internal/zoned"
)

// snapshot is everything one tool call needs, read once through the
// materialised reads (design D3: personal data volumes, filtered in memory).
// Tombstoned entities are never loaded.
type snapshot struct {
	projects map[string]opsync.Entity
	projList []opsync.Entity
	labels   map[string]string // id → name
	sections map[string]string // id → name
	tasks    []opsync.Entity
	people   map[string]string // account id → display name
	// members maps a shared project id onto its current members (chore-rotation).
	members map[string]map[string]bool
	// memberRows keeps each shared project's members with their names and
	// emails, for an assignee named by email or name (mcp-assignee).
	memberRows map[string][]opsync.Member
	shared     map[string]opsync.ProjectAccess
	// sectionProject maps a section id onto its project id (write validation).
	sectionProject map[string]string
	// sectionRows are the live section rows, for the flow of their tasks (project-flow-modes).
	sectionRows []opsync.Entity
	labelList   []opsync.Entity
	// fieldDefs maps a project id onto the custom fields that apply to it, its
	// ancestors' first (custom-fields, inherited-custom-fields); fieldsFor fills
	// it on first use from allFieldDefs.
	fieldDefs    map[string][]opsync.Entity
	allFieldDefs []opsync.Entity
	// tracked is every member's live tracked minutes per task, a running entry
	// to the server time (time-tracking D11): every entry of the task, the 1.0
	// meaning of tracked_minutes. trackedOccurrence counts a repeating task's
	// current occurrence only (tracked-time-api-compatible).
	tracked, trackedOccurrence map[string]int
	// places are the user's live saved locations by id (task-locations), for
	// writes that link a location by place_id and reads that show its current values.
	places map[string]opsync.Entity
	// keptAway holds the projects kept away from AI assistants (agent-planning-fields
	// D9); they and everything in them are already dropped from the snapshot.
	keptAway map[string]bool
	// idx indexes tasks by id (built on first lookup, reset by apply).
	idx map[string]opsync.Entity
	// bySeries groups the tasks pointing at each series (built on first use,
	// reset by apply; series-exceptions).
	bySeries map[string][]opsync.Entity
	// hasSplit is set with bySeries when a task continues a split series.
	hasSplit bool
	// workspaces are the user's workspaces (OpenSpec change workspaces);
	// part places projects and tasks in them (built on first use, reset by apply).
	workspaces []opsync.Workspace
	part       *opsync.Partition
	// userID is the person the snapshot is of; fplace says which workspace's
	// fields apply to a project (workspace-fields, built on first use).
	userID string
	fplace *opsync.FieldPlace
	// kept holds the kept subtasks (keep-open-subtasks D5): open under a
	// completed ancestor, left out of lists, search and counts, still in their
	// parent's subtasks and reachable by id (built on first use, reset by apply).
	kept map[string]bool
}

// keptAway resolves which of the user's projects are kept away from AI
// assistants, inherited ones included (nil without a store or a row).
func (r *Registry) keptAway(ctx context.Context, projects []opsync.Entity) (map[string]bool, error) {
	if r.exclusions == nil {
		return nil, nil
	}
	own, err := r.exclusions.own(ctx)
	if err != nil || len(own) == 0 {
		return nil, err
	}
	parents := make(map[string]string, len(projects))
	for _, p := range projects {
		parents[p.String("id")] = p.String("parent_id")
	}
	out := map[string]bool{}
	for id, st := range Resolve(own, parents) {
		if st.KeptAway {
			out[id] = true
		}
	}
	return out, nil
}

func (r *Registry) load(ctx context.Context, userID string) (*snapshot, error) {
	return r.loadWith(ctx, userID, nil)
}

// taskReader reads a snapshot's tasks in place of every live task (live:
// not deleted); ok false reads them all after all.
type taskReader func(ctx context.Context) (tasks []opsync.Entity, ok bool, err error)

// loadWith is load with the tasks read by tasks when it is not nil: a tool
// whose answer depends on a few tasks reads only those (searchTasks). Every
// other part of the snapshot is the same.
func (r *Registry) loadWith(ctx context.Context, userID string, tasks taskReader) (*snapshot, error) {
	snap := &snapshot{userID: userID, projects: map[string]opsync.Entity{}, labels: map[string]string{}, sections: map[string]string{}, people: map[string]string{}, members: map[string]map[string]bool{}, sectionProject: map[string]string{}, fieldDefs: map[string][]opsync.Entity{}}
	var err error
	if snap.projList, err = r.list(ctx, userID, "project", false); err != nil {
		return nil, err
	}
	if snap.keptAway, err = r.keptAway(ctx, snap.projList); err != nil {
		return nil, err
	}
	if len(snap.keptAway) > 0 {
		live := snap.projList[:0]
		for _, p := range snap.projList {
			if !snap.keptAway[p.String("id")] {
				live = append(live, p)
			}
		}
		snap.projList = live
	}
	for _, p := range snap.projList {
		snap.projects[str(p, "id")] = p
	}
	labels, err := r.list(ctx, userID, "label", false)
	if err != nil {
		return nil, err
	}
	snap.labelList = labels
	for _, l := range labels {
		snap.labels[str(l, "id")] = str(l, "name")
	}
	sections, err := r.list(ctx, userID, "section", false)
	if err != nil {
		return nil, err
	}
	for _, sec := range sections {
		if snap.keptAway[sec.String("project_id")] {
			continue
		}
		snap.sections[str(sec, "id")] = str(sec, "name")
		snap.sectionProject[str(sec, "id")] = sec.String("project_id")
		snap.sectionRows = append(snap.sectionRows, sec)
	}
	defs, err := r.list(ctx, userID, "field", false)
	if err != nil {
		return nil, err
	}
	for _, d := range defs {
		if snap.keptAway[d.String("project_id")] {
			continue
		}
		snap.allFieldDefs = append(snap.allFieldDefs, d)
	}
	narrowed := false
	if tasks != nil {
		if snap.tasks, narrowed, err = tasks(ctx); err != nil {
			return nil, err
		}
	}
	if !narrowed {
		if snap.tasks, err = r.list(ctx, userID, "task", false); err != nil {
			return nil, err
		}
	}
	hidden := map[string]bool{}
	if len(snap.keptAway) > 0 {
		live := snap.tasks[:0]
		for _, t := range snap.tasks {
			if snap.keptAway[t.String("project_id")] {
				hidden[t.String("id")] = true
				continue
			}
			live = append(live, t)
		}
		snap.tasks = live
	}
	entries, err := r.list(ctx, userID, "time_entry", false)
	if err != nil {
		return nil, err
	}
	list := make([]timetrack.Entry, 0, len(entries))
	for _, e := range entries {
		if hidden[e.String("task_id")] {
			continue
		}
		list = append(list, timetrack.FromRow(e))
	}
	places, err := r.list(ctx, userID, "place", false)
	if err != nil {
		return nil, err
	}
	snap.places = make(map[string]opsync.Entity, len(places))
	for _, pl := range places {
		snap.places[pl.String("id")] = pl
	}
	occ := make([]timetrack.Occurrence, 0, len(snap.tasks))
	for _, t := range snap.tasks {
		occ = append(occ, timetrack.OccurrenceFromRow(t))
	}
	snap.tracked = timetrack.TotalsByTask(list, r.now().UnixMilli(), nil)
	snap.trackedOccurrence = timetrack.CurrentTotals(list, occ, r.now().UnixMilli())
	if err := r.loadWorkspaces(ctx, userID, snap); err != nil {
		return nil, err
	}
	if snap.shared, err = r.sync.SharedProjects(ctx, userID); err != nil {
		return nil, err
	}
	if len(snap.shared) > 0 {
		ms, err := r.sync.Memberships(ctx, userID)
		if err != nil {
			return nil, err
		}
		snap.memberRows = make(map[string][]opsync.Member, len(ms))
		for _, m := range ms {
			snap.memberRows[m.ProjectID] = m.Members
			snap.members[m.ProjectID] = map[string]bool{}
			for _, mem := range m.Members {
				snap.members[m.ProjectID][mem.UserID] = true
				name := mem.Name
				if name == "" {
					name = mem.Email
				}
				snap.people[mem.UserID] = name
			}
		}
	}
	return snap, nil
}

// visible reports whether a task belongs in cross-project results: its project
// (if any) is loaded, i.e. not deleted, and not archived unless asked for.
func (snap *snapshot) visible(t opsync.Entity, includeArchived bool) bool {
	pid := str(t, "project_id")
	if pid == "" {
		return true
	}
	p, ok := snap.projects[pid]
	if !ok {
		return false
	}
	return includeArchived || !p.Bool("archived")
}

func (snap *snapshot) projectName(pid string) string {
	if pid == "" {
		return "Inbox"
	}
	if p, ok := snap.projects[pid]; ok {
		return str(p, "name")
	}
	return ""
}

// ---- entity field helpers ----

// str reads a string field. An end-to-end encrypted value (OpenSpec `e2ee`)
// reads as e2ee.Placeholder: the server holds no key, and an assistant must
// never be handed "enc:v1:…" as if it were a title. It stays private: an
// encryption-aware display helper.
func str(e opsync.Entity, field string) string {
	return e2ee.Display(rawStr(e, field))
}

// rawStr reads a string field as stored (ciphertext included). It stays for
// the encryption sites (str, ciphertext checks); elsewhere use Entity.String.
func rawStr(e opsync.Entity, field string) string {
	var v string
	if raw, ok := e[field]; ok {
		_ = json.Unmarshal(raw, &v)
	}
	return v
}

func strPtr(e opsync.Entity, field string) *string {
	v := str(e, field)
	if v == "" {
		return nil
	}
	return &v
}

// plainOrEmpty is a string field for matching: "" when it is ciphertext.
func plainOrEmpty(e opsync.Entity, field string) string {
	if v := rawStr(e, field); !e2ee.IsCiphertext(v) {
		return v
	}
	return ""
}

func isOpen(t opsync.Entity) bool { return t.Number("completed_at") == 0 }

// inboxTask is the part of a task the Inbox rule reads (internal/inbox).
func inboxTask(t opsync.Entity) inbox.Task {
	return inbox.Task{
		ProjectID: t.String("project_id"),
		HasDue:    taskDue(t) != nil,
		Start:     t.String("start"),
		Completed: !isOpen(t),
		Deleted:   t.Number("deleted_at") != 0,
		ParentID:  t.String("parent_id"),
		Sector:    t.String("sector"),
	}
}

// inboxRule returns the Inbox rule (internal/inbox, OpenSpec change inbox-means-unplaced)
// over this snapshot: open, live, not placed, and no placed parent. Build it once per
// pass; it indexes the snapshot's tasks.
func (snap *snapshot) inboxRule() func(opsync.Entity) bool {
	byID := make(map[string]opsync.Entity, len(snap.tasks))
	for _, t := range snap.tasks {
		byID[str(t, "id")] = t
	}
	parentOf := func(id string) (inbox.Task, bool) {
		p, ok := byID[id]
		if !ok {
			return inbox.Task{}, false
		}
		return inboxTask(p), true
	}
	return func(t opsync.Entity) bool { return inbox.IsTask(inboxTask(t), parentOf) }
}

func priority(t opsync.Entity) int {
	p := int(t.Number("priority"))
	if p < 1 || p > 4 {
		return 4
	}
	return p
}

func stringList(e opsync.Entity, field string) []string {
	var v []string
	if raw, ok := e[field]; ok {
		_ = json.Unmarshal(raw, &v)
	}
	return v
}

// isoTime renders a Unix millisecond timestamp for assistants (nil for 0).
func isoTime(ms float64) *string {
	if ms <= 0 {
		return nil
	}
	s := time.UnixMilli(int64(ms)).UTC().Format(time.RFC3339)
	return &s
}

// ---- due dates ----

type due struct {
	Date string  `json:"date"`
	Time *string `json:"time,omitempty"`
	TZ   *string `json:"tz,omitempty"`
}

// dueOut is a task's due as stored plus, for a zoned due, its wall date and
// time in the requested time zone.
type dueOut struct {
	due
	LocalDate string `json:"local_date,omitempty"`
	LocalTime string `json:"local_time,omitempty"`
}

func taskDue(t opsync.Entity) *due {
	raw, ok := t["due"]
	if !ok || string(raw) == "null" {
		return nil
	}
	var d due
	if json.Unmarshal(raw, &d) != nil || d.Date == "" {
		return nil
	}
	return &d
}

// localDue is the calendar date and clock ("" without time) of a due seen from
// loc: a floating due is the same everywhere, a zoned one is converted.
func localDue(d *due, loc *time.Location) (date, clock string) {
	if d.Time != nil {
		clock = *d.Time
	}
	if d.TZ == nil || d.Time == nil {
		return d.Date, clock
	}
	zl, err := zoned.Load(*d.TZ)
	if err != nil {
		return d.Date, clock
	}
	at, err := zoned.Instant(d.Date, *d.Time, zl)
	if err != nil {
		return d.Date, clock
	}
	return zoned.Local(at, loc)
}

// ---- output shapes ----

// Every user-written string (titles, descriptions, names, comment bodies)
// travels inside an `untrusted_text` object, and every result carries Notice
// (design D9.5): a cooperative model treats that text as data. The server's
// defences never depend on it.

// taskText is the user-written text of a task.
type taskText struct {
	Title       string   `json:"title"`
	Description *string  `json:"description,omitempty"`
	Project     string   `json:"project"`
	Section     string   `json:"section,omitempty"`
	Labels      []string `json:"labels"`
	Assignee    string   `json:"assignee,omitempty"`
	// Rotation names the people who take turns, in order (chore-rotation).
	Rotation []string `json:"rotation,omitempty"`
	// CoAssignees names the other people assigned, in the order of co_assignees.
	CoAssignees []string `json:"co_assignees,omitempty"`
	// Fields holds the string custom field values (text, link, date, choice)
	// keyed by definition id: people wrote them (custom-fields).
	Fields map[string]string `json:"fields,omitempty"`
	// Origin holds the free text of the task's origin, its page title and URL
	// (OpenSpec change task-origin, design D11) and an Obsidian note's path;
	// kind, provider and an external id are in taskOut.Origin.
	Origin *originText `json:"origin,omitempty"`
	// Location holds the name and address of the task's location
	// (agent-planning-fields D4); its coordinates and place_id are in taskOut.Location.
	Location *locationText `json:"location,omitempty"`
	// BillingText is the text for the invoice (billable-tasks), when set.
	BillingText string `json:"billing_text,omitempty"`
	// Requester is who opened a desk request through a public form (desk-forms).
	Requester *requesterText `json:"requester,omitempty"`
}

// locationText is the user-written part of a task's location.
type locationText struct {
	Name    string `json:"name,omitempty"`
	Address string `json:"address,omitempty"`
}

// locationOut is the structural part of a task's location.
type locationOut struct {
	Lat     *float64 `json:"lat,omitempty"`
	Lon     *float64 `json:"lon,omitempty"`
	PlaceID string   `json:"place_id,omitempty"`
}

// originText is the user-written part of a task's origin.
type originText struct {
	Title string `json:"title,omitempty"`
	URL   string `json:"url,omitempty"`
	// Note is an Obsidian origin's vault-relative note path (obsidian-origin).
	Note string `json:"note,omitempty"`
}

// originOut is the structural part of a task's origin.
type originOut struct {
	Kind     string `json:"kind"`
	Provider string `json:"provider,omitempty"`
	ID       string `json:"id,omitempty"`
}

type taskOut struct {
	ID         string   `json:"id"`
	Untrusted  taskText `json:"untrusted_text"`
	ProjectID  *string  `json:"project_id"`
	SectionID  *string  `json:"section_id,omitempty"`
	ParentID   *string  `json:"parent_id,omitempty"`
	Priority   int      `json:"priority"`
	Due        *dueOut  `json:"due"`
	Overdue    bool     `json:"overdue,omitempty"`
	LabelIDs   []string `json:"label_ids"`
	AssigneeID *string  `json:"assignee_id,omitempty"`
	// Rotation is the account ids of the people who take turns on a recurring
	// task, in order; completing it assigns the next (chore-rotation).
	Rotation []string `json:"rotation,omitempty"`
	// CoAssignees is the account ids of the other people assigned besides the
	// assignee (multiple-assignees).
	CoAssignees []string `json:"co_assignees,omitempty"`
	Recurrence  *string  `json:"recurrence,omitempty"`
	// NextOccurrences are the next three projected dates of an open recurring
	// task (floating YYYY-MM-DD), from the calculator every device draws
	// with (OpenSpec change series-occurrences, design D7).
	NextOccurrences []string `json:"next_occurrences,omitempty"`
	// SeriesID and OccurrenceDate are set on an occurrence record: the series
	// and the occurrence date it stands for, even when it was moved to
	// another day (OpenSpec change series-exceptions).
	SeriesID        *string `json:"series_id,omitempty"`
	OccurrenceDate  *string `json:"occurrence_date,omitempty"`
	EstimateMinutes *int    `json:"estimate_minutes,omitempty"`
	Completed       bool    `json:"completed"`
	CompletedAt     *string `json:"completed_at,omitempty"`
	// CompletedBy is the account id of whoever completed the task, when known
	// (OpenSpec change completed-date-filters).
	CompletedBy *string `json:"completed_by,omitempty"`
	CreatedAt   *string `json:"created_at,omitempty"`
	// CreatedBy is the account id of whoever created the task, when known
	// (OpenSpec change task-created-by).
	CreatedBy *string `json:"created_by,omitempty"`
	// Shared is true for tasks of a shared project: other members may have
	// written its text (design D9.6).
	Shared bool `json:"shared,omitempty"`
	// Encrypted is true when the title or description is end-to-end encrypted
	// (OpenSpec `e2ee`) and therefore shown as a placeholder.
	Encrypted bool `json:"encrypted,omitempty"`
	// Habit is true for a recurring task tracked as a habit (OpenSpec change
	// habits, design D7). create_tasks and update_tasks set it (habits-assistant).
	Habit bool `json:"habit,omitempty"`
	// Fields holds the number, checkbox and empty (null) custom field values of
	// the task's project's definitions keyed by definition id; string values are
	// in untrusted_text.fields (custom-fields).
	Fields map[string]any `json:"fields"`
	// Origin is where the task came from, null when unset or encrypted
	// (OpenSpec change task-origin); its title and URL are in untrusted_text.
	Origin *originOut `json:"origin"`
	// TrackedMinutes is the task's live tracked time, every member's entries
	// and a running one to the server time (OpenSpec change time-tracking):
	// every entry of the task, a repeating task's earlier occurrences included.
	TrackedMinutes int `json:"tracked_minutes"`
	// TrackedMinutesOccurrence is set on a repeating task only: the minutes of
	// its current occurrence, the entries since it was last completed or skipped
	// (OpenSpec changes fix-recurring-tracked-time, tracked-time-api-compatible).
	TrackedMinutesOccurrence *int `json:"tracked_minutes_occurrence,omitempty"`
	// Planning fields (OpenSpec change agent-planning-fields, design D4):
	// deadline and start as stored (start may be "someday"), evening, the ids
	// the task waits for and blocked, true while any of them is open. Location
	// is null when unset or encrypted; its name and address are in untrusted_text.
	Deadline *string `json:"deadline"`
	Start    *string `json:"start"`
	Evening  bool    `json:"evening"`
	// Span is true when the task is drawn across the days from start to its
	// due date (OpenSpec change multi-day-tasks); left out otherwise.
	Span bool `json:"span,omitempty"`
	// DayPart is "morning", "afternoon" or null (OpenSpec change day-parts);
	// Evening stays the evening flag.
	DayPart *string `json:"day_part"`
	// Energy is "deep", "medium", "low", "minimal" or null (OpenSpec change task-energy).
	Energy *string `json:"energy"`
	// Billable is true when the task is billable by its own flag or its
	// project's, BillableByProject when the project's flag makes it so
	// (OpenSpec change billable-tasks); its billing text is in untrusted_text.
	Billable          bool `json:"billable"`
	BillableByProject bool `json:"billable_by_project,omitempty"`
	// Sector is the time sector as stored (2026-W45, 2026-11, 2026-Q4) or null
	// (OpenSpec change time-sectors); plaintext for encrypted accounts too.
	Sector    *string      `json:"sector"`
	BlockedBy []string     `json:"blocked_by"`
	Blocked   bool         `json:"blocked"`
	Location  *locationOut `json:"location"`
	// WaitingForSlot is set by today_summary only (OpenSpec change
	// today-closed-list): true when the user's Today limit keeps the task
	// waiting for a slot.
	WaitingForSlot *bool `json:"waiting_for_slot,omitempty"`
	// TimeSensitive is set by today_summary on a waiting task only (OpenSpec
	// change today-waiting-time-sensitive): true when it is due today with a
	// time or its deadline is today.
	TimeSensitive *bool `json:"time_sensitive,omitempty"`
	// TimePassed is set by today_summary on a time-sensitive waiting task only
	// (OpenSpec change today-waiting-time-passed): true once its time today is
	// before now in the asked time zone (a deadline without a time never is).
	TimePassed *bool `json:"time_passed,omitempty"`
	// Urgency and UrgencyParts are set by list_tasks with sort urgency only
	// (OpenSpec change urgency-sort): the score and its non-zero components.
	Urgency      *float64        `json:"urgency,omitempty"`
	UrgencyParts *[]urgency.Part `json:"urgency_parts,omitempty"`
	// RequestStatus is a desk request's status (desk-forms); its requester is
	// in untrusted_text.
	RequestStatus *string `json:"request_status,omitempty"`
}

// render builds the assistant-facing view of a task, evaluating dates in loc
// against today (a YYYY-MM-DD in loc).
func (snap *snapshot) render(t opsync.Entity, loc *time.Location, today string, withDescription bool) taskOut {
	out := taskOut{
		ID: str(t, "id"), Untrusted: taskText{Title: str(t, "title"), Labels: []string{}},
		ProjectID: strPtr(t, "project_id"), ParentID: strPtr(t, "parent_id"),
		Priority: priority(t), LabelIDs: []string{},
		Recurrence: strPtr(t, "recurrence"), Habit: string(t["habit"]) == "true", Completed: !isOpen(t), TrackedMinutes: snap.tracked[str(t, "id")],
		CompletedAt: isoTime(t.Number("completed_at")), CreatedAt: isoTime(t.Number("created_at")),
		CreatedBy: strPtr(t, "created_by"),
	}
	if out.Completed {
		out.CompletedBy = strPtr(t, "completed_by")
	}
	if out.Recurrence != nil {
		m := snap.trackedOccurrence[out.ID]
		out.TrackedMinutesOccurrence = &m
	}
	// An occurrence record names its series and the date it stands for
	// (OpenSpec change series-exceptions, design D11).
	if sid := str(t, "series_id"); sid != "" && opsync.IsRecordOf(sid, t) {
		out.SeriesID = &sid
		date := opsync.RecordDate(t)
		out.OccurrenceDate = &date
	}
	out.Encrypted = e2ee.IsCiphertext(rawStr(t, "title")) || e2ee.IsCiphertext(rawStr(t, "description"))
	pid := str(t, "project_id")
	out.Untrusted.Project = snap.projectName(pid)
	_, out.Shared = snap.shared[pid]
	if withDescription {
		d := str(t, "description")
		out.Untrusted.Description = &d
	}
	if sid := str(t, "section_id"); sid != "" {
		if name, ok := snap.sections[sid]; ok {
			out.SectionID, out.Untrusted.Section = &sid, name
		}
	}
	for _, lid := range stringList(t, "labels") {
		if name, ok := snap.labels[lid]; ok {
			out.Untrusted.Labels = append(out.Untrusted.Labels, name)
			out.LabelIDs = append(out.LabelIDs, lid)
		}
	}
	if aid := str(t, "assignee_id"); aid != "" {
		out.AssigneeID = &aid
		out.Untrusted.Assignee = snap.people[aid]
	}
	if people := opsync.RowPeople(t); out.AssigneeID != nil {
		out.CoAssignees = people[1:]
	} else {
		out.CoAssignees = people
	}
	for _, id := range out.CoAssignees {
		out.Untrusted.CoAssignees = append(out.Untrusted.CoAssignees, snap.people[id])
	}
	snap.rotationView(t, &out)
	if m := int(t.Number("estimate_minutes")); m > 0 {
		out.EstimateMinutes = &m
	}
	out.Fields, out.Untrusted.Fields = snap.fieldValues(t)
	if e2ee.IsCiphertextJSON(t["origin"]) {
		out.Encrypted = true
	} else if o, err := origin.Decode(t["origin"]); err == nil {
		out.Origin = &originOut{Kind: o.Kind, Provider: o.Provider, ID: o.ID}
		text := originText{Title: o.Title, URL: o.URL}
		if o.Kind == origin.KindObsidian {
			// A note's path is the user's own text (obsidian-origin), not an external id.
			out.Origin.ID, text.Note = "", o.ID
		}
		if text != (originText{}) {
			out.Untrusted.Origin = &text
		}
	}
	out.Deadline, out.Start = strPtr(t, "deadline"), strPtr(t, "start")
	out.Evening, out.Span = t.Bool("evening"), t.Bool("span")
	if part := daypart.OfRow(t); daypart.Stored(part) {
		out.DayPart = &part
	}
	if e := str(t, "energy"); slices.Contains(opsync.EnergyLevels, e) {
		out.Energy = &e
	}
	if sec := str(t, "sector"); sec != "" {
		out.Sector = &sec
	}
	if p, ok := snap.projects[str(t, "project_id")]; ok && p.Bool("billable") {
		out.Billable, out.BillableByProject = true, true
	}
	out.Billable = out.Billable || t.Bool("billable")
	// An encrypted account's text is ciphertext here; agents read it through the relay or not at all.
	if bt := str(t, "billing_text"); !e2ee.IsCiphertext(bt) {
		out.Untrusted.BillingText = bt
	}
	out.BlockedBy = stringList(t, "blocked_by")
	if out.BlockedBy == nil {
		out.BlockedBy = []string{}
	}
	out.Blocked = snap.blockedNow(t)
	snap.renderLocation(t, &out)
	renderRequest(t, &out)
	if d := taskDue(t); d != nil {
		o := &dueOut{due: *d}
		date, clock := localDue(d, loc)
		if d.TZ != nil {
			o.LocalDate, o.LocalTime = date, clock
		}
		out.Due = o
		// A habit is never late: a day not kept is missed (#2948, #3482).
		out.Overdue = isOpen(t) && date < today && !habits.IsHabit(t)
		out.NextOccurrences = snap.nextOccurrences(t, d.Date, today)
	}
	return out
}

// ---- custom fields (OpenSpec custom-fields, design D6) ----

// fieldOut is a custom field definition as assistants see it: its name is
// user text, its options too.
type fieldOut struct {
	ID   string `json:"id"`
	Type string `json:"type"`
	// InheritedFrom is the id of the project above that defines the field,
	// when it is inherited (inherited-custom-fields); empty for the project's own.
	InheritedFrom string `json:"inherited_from,omitempty"`
	// Workspace is the defining workspace's id (workspace-fields), "*" for a
	// global field (global-fields); empty for a project's field.
	Workspace string    `json:"workspace_id,omitempty"`
	Untrusted fieldText `json:"untrusted_text"`
}

// fieldsFor lists the custom fields that apply to a project: the global
// fields (global-fields), its workspace's fields (workspace-fields), then the
// live definitions of its ancestors, farthest first, then its own (none for Inbox).
func (snap *snapshot) fieldsFor(pid string) []opsync.Entity {
	if pid == "" {
		return nil
	}
	if defs, ok := snap.fieldDefs[pid]; ok {
		return defs
	}
	defs := opsync.ApplicableFields(pid, snap.projects, snap.allFieldDefs, snap.fieldPlace())
	snap.fieldDefs[pid] = defs
	return defs
}

// fieldPlace says which workspace's fields apply to a project: the
// person's own projects in a workspace they own (workspace-fields D2).
func (snap *snapshot) fieldPlace() *opsync.FieldPlace {
	if snap.fplace == nil {
		snap.fplace = opsync.NewFieldPlace(snap.partition(), snap.workspaces, snap.shared, snap.userID)
	}
	return snap.fplace
}

type fieldText struct {
	Name    string   `json:"name"`
	Options []string `json:"options,omitempty"`
}

func (snap *snapshot) renderFields(pid string) []fieldOut {
	out := []fieldOut{}
	for _, d := range snap.fieldsFor(pid) {
		f := fieldOut{ID: str(d, "id"), Type: str(d, "type"), Untrusted: fieldText{Name: str(d, "name")}}
		if opsync.IsWorkspaceField(d) {
			f.Workspace = opsync.FieldWorkspace(d, snap.fieldPlace())
		} else if owner := d.String("project_id"); owner != pid {
			f.InheritedFrom = owner
		}
		if opsync.HasOptions(f.Type) {
			if opts := rawStr(d, "options"); e2ee.IsCiphertext(opts) {
				f.Untrusted.Options = []string{e2ee.Placeholder}
			} else {
				f.Untrusted.Options = opsync.FieldOptions(opts)
			}
		}
		out = append(out, f)
	}
	return out
}

// fieldValues splits the values a task holds for its project's live
// definitions: numbers, booleans and nulls, and strings (user text; an
// encrypted one reads as the placeholder). Values of other definitions stay in
// the data and are not shown, like in the app.
func (snap *snapshot) fieldValues(t opsync.Entity) (map[string]any, map[string]string) {
	plain := map[string]any{}
	var text map[string]string
	for _, d := range snap.fieldsFor(t.String("project_id")) {
		id := str(d, "id")
		raw, ok := t[opsync.FieldValuePrefix+id]
		if !ok {
			continue
		}
		var v any
		if json.Unmarshal(raw, &v) != nil {
			continue
		}
		if s, isStr := v.(string); isStr {
			if text == nil {
				text = map[string]string{}
			}
			text[id] = e2ee.Display(s)
			continue
		}
		plain[id] = v
	}
	return plain, text
}

// fieldPatch validates a `fields` argument against the live definitions of the
// project a task is in (after the write) and returns one patch entry per value.
//
// Two spellings are accepted: an object keyed by field id with typed values
// (`{"<id>": 120}`, the REST shape), and the list the tool schema advertises,
// `[{"id": "<id>", "value": "120"}]`, whose values are strings (or null)
// read by the field's type, because strict tool modes take neither an
// id-keyed map nor a value of several types.
func (snap *snapshot) fieldPatch(prefix, pid string, raw json.RawMessage, encrypted bool) (map[string]json.RawMessage, error) {
	defs := map[string]opsync.Entity{}
	for _, d := range snap.fieldsFor(pid) {
		defs[str(d, "id")] = d
	}
	var values map[string]json.RawMessage
	if strings.HasPrefix(strings.TrimSpace(string(raw)), "[") {
		var list []struct {
			ID    string  `json:"id"`
			Value *string `json:"value"`
		}
		if json.Unmarshal(raw, &list) != nil || len(list) > opsync.MaxFieldsPerProject {
			return nil, argErr(fmt.Sprintf("%sfields: must be a list of at most %d {id, value} items (see list_projects)", prefix, opsync.MaxFieldsPerProject))
		}
		values = map[string]json.RawMessage{}
		for _, it := range list {
			v, err := fieldFromText(defs[it.ID], it.Value)
			if err != nil {
				return nil, argErr(fmt.Sprintf("%sfields.%s: %v", prefix, it.ID, err))
			}
			values[it.ID] = v
		}
	} else if json.Unmarshal(raw, &values) != nil || values == nil {
		return nil, argErr(prefix + "fields: must be a list of {id, value} items or an object keyed by field id (see list_projects)")
	}
	ids := make([]string, 0, len(values))
	for id := range values {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	out := map[string]json.RawMessage{}
	for _, id := range ids {
		d, ok := defs[id]
		if _, valid := opsync.FieldValueID(opsync.FieldValuePrefix + id); !ok || !valid {
			return nil, argErr(fmt.Sprintf("%sfields.%s: no such field in the task's project (see list_projects)", prefix, id))
		}
		if msg := opsync.CheckFieldValue(d, values[id]); msg != "" {
			return nil, argErr(fmt.Sprintf("%sfields.%s: the %s field %s", prefix, id, str(d, "type"), msg))
		}
		// An encrypted account's string values are content the server cannot
		// encrypt (e2ee D7): numbers and checkboxes still work.
		if encrypted && strings.HasPrefix(strings.TrimSpace(string(values[id])), `"`) {
			return nil, encryptionErr()
		}
		out[opsync.FieldValuePrefix+id] = values[id]
	}
	return out, nil
}

// fieldFromText reads a list item's string value by its field's type: a number
// for number fields, true or false for checkboxes, the text otherwise; nil
// clears. An unknown definition passes the text on to be refused by id.
func fieldFromText(def opsync.Entity, v *string) (json.RawMessage, error) {
	if v == nil {
		return nullRaw, nil
	}
	s := strings.TrimSpace(*v)
	switch str(def, "type") {
	case "number":
		n, err := strconv.ParseFloat(s, 64)
		if err != nil || math.IsInf(n, 0) || math.IsNaN(n) {
			return nil, fmt.Errorf("the number field must be a number, got %q", *v)
		}
		return raw(n), nil
	case "checkbox":
		switch strings.ToLower(s) {
		case "true":
			return json.RawMessage("true"), nil
		case "false":
			return json.RawMessage("false"), nil
		}
		return nil, fmt.Errorf("the checkbox field must be true or false, got %q", *v)
	}
	return raw(*v), nil
}

// ---- ordering and cursors ----

// taskKey orders tasks by local due date and time (undated last), then
// priority and creation time; ids break ties.
func taskKey(t opsync.Entity, loc *time.Location) string {
	date, clock := "~", "~"
	if d := taskDue(t); d != nil {
		date, clock = localDue(d, loc)
		if clock == "" {
			clock = "~"
		}
	}
	return fmt.Sprintf("%s|%s|%d|%s", date, clock, priority(t), sortableFloat(t.Number("created_at")))
}

// dueKey is the due date and clock of taskKey ("~" for none, so undated tasks come last).
func dueKey(t opsync.Entity, loc *time.Location) string {
	date, clock := "~", "~"
	if d := taskDue(t); d != nil {
		date, clock = localDue(d, loc)
		if clock == "" {
			clock = "~"
		}
	}
	return date + "|" + clock
}

// sortableFloat encodes f so that string order matches numeric order.
func sortableFloat(f float64) string {
	b := math.Float64bits(f)
	if b&(1<<63) != 0 {
		b = ^b
	} else {
		b |= 1 << 63
	}
	return fmt.Sprintf("%016x", b)
}

type keyed[T any] struct {
	key, id string
	v       T
}

type cursorData struct {
	K string `json:"k"`
	I string `json:"i"`
}

func encodeCursor(key, id string) string {
	b, _ := json.Marshal(cursorData{K: key, I: id})
	return base64.RawURLEncoding.EncodeToString(b)
}

func decodeCursor(c string) (cursorData, error) {
	var d cursorData
	b, err := base64.RawURLEncoding.DecodeString(c)
	if err != nil || json.Unmarshal(b, &d) != nil || d.I == "" {
		return d, argErr("cursor: invalid cursor")
	}
	return d, nil
}

// page sorts items by (key, id) and returns at most limit of them after the
// cursor, with the cursor of the next page ("" when this is the last).
func page[T any](items []keyed[T], cursor string, limit int) ([]T, string, error) {
	sort.Slice(items, func(i, j int) bool {
		if items[i].key != items[j].key {
			return items[i].key < items[j].key
		}
		return items[i].id < items[j].id
	})
	start := 0
	if cursor != "" {
		c, err := decodeCursor(cursor)
		if err != nil {
			return nil, "", err
		}
		start = sort.Search(len(items), func(i int) bool {
			if items[i].key != c.K {
				return items[i].key > c.K
			}
			return items[i].id > c.I
		})
	}
	end := min(start+limit, len(items))
	out := make([]T, 0, end-start)
	for _, it := range items[start:end] {
		out = append(out, it.v)
	}
	next := ""
	if end < len(items) && end > start {
		last := items[end-1]
		next = encodeCursor(last.key, last.id)
	}
	return out, next, nil
}

// ---- argument parsing ----

type args map[string]json.RawMessage

func (a args) present(name string) bool {
	raw, ok := a[name]
	return ok && string(raw) != "null"
}

func (a args) str(name string) (string, error) {
	if !a.present(name) {
		return "", nil
	}
	var v string
	if json.Unmarshal(a[name], &v) != nil {
		return "", argErr(name + ": must be a string")
	}
	return strings.TrimSpace(v), nil
}

func (a args) boolean(name string) (bool, error) {
	if !a.present(name) {
		return false, nil
	}
	var v bool
	if json.Unmarshal(a[name], &v) != nil {
		return false, argErr(name + ": must be true or false")
	}
	return v, nil
}

// integer reads an integral JSON number (2 and 2.0 are accepted, 2.5 is not).
func (a args) integer(name string) (int, bool, error) {
	if !a.present(name) {
		return 0, false, nil
	}
	var f float64
	if json.Unmarshal(a[name], &f) != nil || f != math.Trunc(f) || math.Abs(f) > 1e9 {
		return 0, false, argErr(name + ": must be an integer")
	}
	return int(f), true, nil
}

func (a args) limit() (int, error) {
	n, ok, err := a.integer("limit")
	if err != nil {
		return 0, err
	}
	if !ok {
		return MaxItems, nil
	}
	if n < 1 {
		return 0, argErr("limit: must be at least 1")
	}
	return min(n, MaxItems), nil
}

func (a args) location() (*time.Location, error) {
	tz, err := a.str("timezone")
	if err != nil {
		return nil, err
	}
	return parseZone(tz, "timezone")
}

func parseZone(tz, name string) (*time.Location, error) {
	if tz == "" || tz == "UTC" {
		return time.UTC, nil
	}
	loc, err := zoned.Load(tz)
	if err != nil {
		return nil, argErr(name + ": unknown IANA time zone " + fmt.Sprintf("%q", tz))
	}
	return loc, nil
}

// ParseCompletionBound reads one end of a completion range (OpenSpec change
// completed-date-filters, design D6): a YYYY-MM-DD date (local midnight in loc),
// an RFC 3339 time or Unix milliseconds, as Unix ms. An empty value is 0 (no
// bound). The REST task list shares it.
func ParseCompletionBound(name, v string, loc *time.Location) (int64, error) {
	v = strings.TrimSpace(v)
	if v == "" {
		return 0, nil
	}
	if loc == nil {
		loc = time.UTC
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
	return 0, argErr(name + ": must be a date (YYYY-MM-DD), an RFC 3339 time or Unix milliseconds")
}

// InCompletionRange reports whether a completion time (Unix ms, 0 = open task)
// falls in [after, before); a zero bound is open. Without bounds every task is in.
func InCompletionRange(completedAt, after, before int64) bool {
	if after == 0 && before == 0 {
		return true
	}
	return completedAt != 0 && (after == 0 || completedAt >= after) && (before == 0 || completedAt < before)
}

func (a args) date(name string) (string, error) {
	v, err := a.str(name)
	if err != nil || v == "" {
		return "", err
	}
	if t, perr := time.Parse("2006-01-02", v); perr != nil || t.Format("2006-01-02") != v {
		return "", argErr(name + ": must be a date in YYYY-MM-DD form")
	}
	return v, nil
}

// isTargetHabit reports a habit measured over periods ("2 times a week"): its
// series stands on a past day between check-ins (#2948).
func isTargetHabit(t opsync.Entity) bool {
	if !habits.IsHabit(t) {
		return false
	}
	_, _, ok := habits.Target(t)
	return ok
}
