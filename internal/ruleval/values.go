// Package ruleval holds the values of an automation rule (OpenSpec change
// automation-rules, design D1 to D4): the trigger, the condition and the actions
// as decoded shapes with their checks, and the condition matcher shared with the
// web client through match.vectors.json. It is a leaf package: internal/sync
// calls the checks for the rule entity's kinds, and the engine in internal/rules
// uses the decoded shapes. Nothing here reads or writes storage.
package ruleval

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/origin"
)

// Bounds of the values (spec "Rule validation").
const (
	MaxIDs          = 32
	MaxIDLen        = 64
	MaxComment      = 2000
	MaxDays         = 365
	MaxMinutes      = 100_000
	MaxRulesPerUser = 50
)

// Trigger kinds (spec "Rule validation").
const (
	TaskCreated   = "task.created"
	TaskCompleted = "task.completed"
	TaskReopened  = "task.reopened"
	LabelAdded    = "label.added"
	LabelRemoved  = "label.removed"
	AssignedToMe  = "assigned.to_me"
	TaskMoved     = "task.moved"
	// TaskChanged fires when one of the trigger's fields of an existing task
	// changes (task-changed-trigger D1).
	TaskChanged = "task.changed"
	DueReached  = "due.reached"
	Overdue     = "overdue"
	Schedule    = "schedule"
	// Manual fires only when the routine is run by hand (routines-engine D7).
	Manual = "manual"
	// Webhook fires only when the routine's address is called
	// (routine-webhook-trigger D1).
	Webhook = "webhook"
	// Note triggers (notes-in-routines D2).
	NoteCreated    = "note.created"
	NoteEdited     = "note.edited"
	NoteLabelAdded = "note.label.added"
)

// TriggerKinds is the closed set of trigger kinds.
var TriggerKinds = []string{TaskCreated, TaskCompleted, TaskReopened, LabelAdded, LabelRemoved, AssignedToMe, TaskMoved, DueReached, Overdue, Schedule, Manual, Webhook,
	NoteCreated, NoteEdited, NoteLabelAdded, TaskChanged}

// ChangedFieldOrder lists the keys of ChangedFields in the order events name them.
var ChangedFieldOrder = []string{"due", "deadline", "start", "project", "section", "priority", "assignee"}

// ChangedFields maps the fields a task.changed trigger can name to the task
// fields they cover (task-changed-trigger D2). Every one is plaintext for
// every account, end-to-end encrypted ones included; title and notes are not
// offered.
var ChangedFields = map[string][]string{
	"due":      {"due"},
	"deadline": {"deadline"},
	"start":    {"start", "start_time"},
	"project":  {"project_id"},
	"section":  {"section_id"},
	"priority": {"priority"},
	"assignee": {"assignee_id"},
}

// NoteConditionKeys are the predicates a note trigger's condition takes
// (notes-in-routines D3): read from the note's project and labels.
var NoteConditionKeys = []string{"project", "labels"}

// IsNoteKind reports a note event kind.
func IsNoteKind(kind string) bool {
	return kind == NoteCreated || kind == NoteEdited || kind == NoteLabelAdded
}

// IsNote reports a trigger whose output is a standalone note: a note event or
// a manual run on a note.
func (t Trigger) IsNote() bool { return IsNoteKind(t.Kind) || (t.Kind == Manual && t.On == "note") }

// IsTimeTrigger reports the kinds the scheduler fires (the rest come from batches).
func IsTimeTrigger(kind string) bool {
	return kind == DueReached || kind == Overdue || kind == Schedule
}

// Trigger is a decoded trigger.
type Trigger struct {
	Kind      string  `json:"kind"`
	LabelID   string  `json:"label_id,omitempty"`
	ProjectID string  `json:"project_id,omitempty"`
	SectionID *string `json:"section_id,omitempty"`
	At        string  `json:"at,omitempty"`
	Weekdays  []int   `json:"weekdays,omitempty"`
	// MonthDays: days of the month (1 to 31, LastDay for "last") instead of
	// weekdays (routines-dynamic-data D5).
	MonthDays []MonthDay `json:"month_days,omitempty"`
	// On is what a manual routine runs on: "task" (also when absent) or
	// "note" (notes-in-routines D2).
	On string `json:"on,omitempty"`
	// Fields are a task.changed trigger's fields, keys of ChangedFields.
	Fields []string `json:"fields,omitempty"`
}

// MonthDay is a day of the month, 1 to 31, or LastDay ("last" in JSON).
type MonthDay int

// LastDay is the month's last day.
const LastDay MonthDay = -1

// UnmarshalJSON reads 1 to 31 or "last".
func (d *MonthDay) UnmarshalJSON(b []byte) error {
	var s string
	if json.Unmarshal(b, &s) == nil {
		if s != "last" {
			return errors.New(`a month day is 1 to 31 or "last"`)
		}
		*d = LastDay
		return nil
	}
	var n int
	if err := json.Unmarshal(b, &n); err != nil {
		return errors.New(`a month day is 1 to 31 or "last"`)
	}
	*d = MonthDay(n)
	return nil
}

// MarshalJSON writes "last" for LastDay.
func (d MonthDay) MarshalJSON() ([]byte, error) {
	if d == LastDay {
		return []byte(`"last"`), nil
	}
	return json.Marshal(int(d))
}

// FiresOn reports whether a schedule fires on a calendar day: its weekday, or
// its day of the month ("last" on the month's last day; 31 never in April).
func (t Trigger) FiresOn(day time.Time) bool {
	if len(t.MonthDays) > 0 {
		last := time.Date(day.Year(), day.Month()+1, 0, 0, 0, 0, 0, day.Location()).Day()
		for _, d := range t.MonthDays {
			if int(d) == day.Day() || (d == LastDay && day.Day() == last) {
				return true
			}
		}
		return false
	}
	wd := int(day.Weekday())
	if wd == 0 {
		wd = 7
	}
	return slices.Contains(t.Weekdays, wd)
}

var hhmm = regexp.MustCompile(`^([01][0-9]|2[0-3]):[0-5][0-9]$`)

func members(raw json.RawMessage, what string) (map[string]json.RawMessage, error) {
	var m map[string]json.RawMessage
	if err := json.Unmarshal(raw, &m); err != nil || m == nil {
		return nil, fmt.Errorf("%s must be an object", what)
	}
	return m, nil
}

func onlyKeys(m map[string]json.RawMessage, what string, allowed ...string) error {
	for k := range m {
		if !slices.Contains(allowed, k) {
			return fmt.Errorf("%s does not allow %q", what, k)
		}
	}
	return nil
}

func checkID(id, what string) error {
	if id == "" || len(id) > MaxIDLen {
		return fmt.Errorf("%s must be an id of 1 to %d characters", what, MaxIDLen)
	}
	return nil
}

func checkIDs(list []string, what string) error {
	if len(list) > MaxIDs {
		return fmt.Errorf("%s may hold at most %d ids", what, MaxIDs)
	}
	for _, id := range list {
		if err := checkID(id, what); err != nil {
			return err
		}
	}
	return nil
}

func strict(raw json.RawMessage, v any, what string) error {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(v); err != nil {
		return fmt.Errorf("%s has a member of the wrong type", what)
	}
	return nil
}

// ParseTrigger decodes and checks a trigger value.
func ParseTrigger(raw json.RawMessage) (Trigger, error) {
	var t Trigger
	m, err := members(raw, "trigger")
	if err != nil {
		return t, err
	}
	var kind string
	if json.Unmarshal(m["kind"], &kind) != nil || !slices.Contains(TriggerKinds, kind) {
		return t, fmt.Errorf("trigger.kind must be one of %v", TriggerKinds)
	}
	allowed := map[string][]string{
		LabelAdded:     {"kind", "label_id"},
		LabelRemoved:   {"kind", "label_id"},
		NoteLabelAdded: {"kind", "label_id"},
		Manual:         {"kind", "on"},
		TaskMoved:      {"kind", "project_id", "section_id"},
		TaskChanged:    {"kind", "fields"},
		Schedule:       {"kind", "at", "weekdays", "month_days"},
	}[kind]
	if allowed == nil {
		allowed = []string{"kind"}
	}
	if err := onlyKeys(m, "trigger "+kind, allowed...); err != nil {
		return t, err
	}
	if err := strict(raw, &t, "trigger"); err != nil {
		return t, err
	}
	switch kind {
	case LabelAdded, LabelRemoved, NoteLabelAdded:
		if err := checkID(t.LabelID, "trigger.label_id"); err != nil {
			return t, err
		}
	case Manual:
		if _, has := m["on"]; has && t.On != "task" && t.On != "note" {
			return t, errors.New(`trigger.on must be "task" or "note"`)
		}
	case TaskMoved:
		if err := checkID(t.ProjectID, "trigger.project_id"); err != nil {
			return t, err
		}
		if t.SectionID != nil {
			if err := checkID(*t.SectionID, "trigger.section_id"); err != nil {
				return t, err
			}
		}
	case TaskChanged:
		if len(t.Fields) == 0 || len(t.Fields) > len(ChangedFields) {
			return t, fmt.Errorf("trigger.fields must list 1 to %d fields", len(ChangedFields))
		}
		seen := map[string]bool{}
		for _, f := range t.Fields {
			if _, ok := ChangedFields[f]; !ok || seen[f] {
				return t, errors.New("trigger.fields must be distinct fields of due, deadline, start, project, section, priority and assignee")
			}
			seen[f] = true
		}
	case Schedule:
		if !hhmm.MatchString(t.At) {
			return t, errors.New("trigger.at must be a time HH:MM")
		}
		_, hasWeekdays := m["weekdays"]
		_, hasMonthDays := m["month_days"]
		if hasWeekdays == hasMonthDays {
			return t, errors.New("trigger.schedule takes exactly one of weekdays and month_days")
		}
		if hasMonthDays {
			return t, checkMonthDays(t.MonthDays)
		}
		if len(t.Weekdays) == 0 || len(t.Weekdays) > 7 {
			return t, errors.New("trigger.weekdays must list 1 to 7 weekdays (1 is Monday)")
		}
		seen := map[int]bool{}
		for _, d := range t.Weekdays {
			if d < 1 || d > 7 || seen[d] {
				return t, errors.New("trigger.weekdays must be distinct days from 1 (Monday) to 7 (Sunday)")
			}
			seen[d] = true
		}
	}
	return t, nil
}

func checkMonthDays(days []MonthDay) error {
	if len(days) == 0 || len(days) > 32 {
		return errors.New(`trigger.month_days must list 1 to 32 days (1 to 31 and "last")`)
	}
	seen := map[MonthDay]bool{}
	for _, d := range days {
		if (d < 1 || d > 31) && d != LastDay || seen[d] {
			return errors.New(`trigger.month_days must be distinct days from 1 to 31 or "last"`)
		}
		seen[d] = true
	}
	return nil
}

// Condition is a decoded condition: every predicate that is set must hold.
type Condition struct {
	Project  *ProjectPred
	Section  *SectionPred
	Labels   *LabelsPred
	Priority *PriorityPred
	Due      *DatePred
	Deadline *DatePred
	Start    string
	Evening  *bool
	Blocked  *bool
	Assignee string
	Origin   *OriginPred
	Habit    *bool
	Estimate *MinutesPred
	Tracked  *MinutesPred
	// Unchanged: no field of the task changed in this many days (routines-dynamic-data D5).
	Unchanged *int
}

// ProjectPred is `project`: one of the ids (and their sub-projects), none of
// them (Not, routine-conditions D2), or no project.
type ProjectPred struct {
	None        bool
	In          []string
	Not         bool
	Descendants bool
}

// SectionPred is `section`: one of the ids, none of them (Not), or no section.
type SectionPred struct {
	None bool
	In   []string
	Not  bool
}

// PriorityPred is `priority`: one of the priorities, or none of them (Not).
type PriorityPred struct {
	In  []int
	Not bool
}

// LabelsPred is `labels`.
type LabelsPred struct {
	Any  []string `json:"any,omitempty"`
	All  []string `json:"all,omitempty"`
	None []string `json:"none,omitempty"`
}

// DatePred is `due` or `deadline`: a word (none, set, today, overdue) or within N days.
type DatePred struct {
	Word   string
	Within int
}

// OriginPred is `origin`: a kind, or none.
type OriginPred struct {
	None bool
	Kind string
}

// MinutesPred is `estimate` or `tracked`: none, at least, or at most.
type MinutesPred struct {
	None bool
	Min  *int
	Max  *int
}

// ConditionKeys is the closed set of predicate names.
var ConditionKeys = []string{"project", "section", "labels", "priority", "due", "deadline", "start", "evening", "blocked", "assignee", "origin", "habit", "estimate", "tracked", "unchanged"}

// ParseCondition decodes and checks a non-null condition value.
func ParseCondition(raw json.RawMessage) (Condition, error) {
	var c Condition
	m, err := members(raw, "condition")
	if err != nil {
		return c, err
	}
	if err := onlyKeys(m, "condition", ConditionKeys...); err != nil {
		return c, err
	}
	for k, v := range m {
		if err := c.parsePredicate(k, v); err != nil {
			return c, err
		}
	}
	return c, nil
}

func word(raw json.RawMessage) (string, bool) {
	var s string
	if json.Unmarshal(raw, &s) != nil {
		return "", false
	}
	return s, true
}

func boolean(raw json.RawMessage, what string) (*bool, error) {
	var b bool
	if json.Unmarshal(raw, &b) != nil {
		return nil, fmt.Errorf("condition.%s must be true or false", what)
	}
	return &b, nil
}

func (c *Condition) parsePredicate(k string, v json.RawMessage) error {
	var err error
	switch k {
	case "project":
		c.Project, err = parseProjectPred(v)
	case "section":
		c.Section, err = parseSectionPred(v)
	case "labels":
		c.Labels, err = parseLabelsPred(v)
	case "priority":
		c.Priority, err = parsePriorityPred(v)
	case "due":
		c.Due, err = parseDatePred(v, "due", "none", "set", "today", "overdue")
	case "deadline":
		c.Deadline, err = parseDatePred(v, "deadline", "none", "set")
	case "start":
		s, ok := word(v)
		if !ok || !slices.Contains([]string{"someday", "deferred", "none"}, s) {
			return errors.New(`condition.start must be "someday", "deferred" or "none"`)
		}
		c.Start = s
	case "assignee":
		s, ok := word(v)
		if !ok || !slices.Contains([]string{"me", "none", "anyone"}, s) {
			return errors.New(`condition.assignee must be "me", "none" or "anyone"`)
		}
		c.Assignee = s
	case "evening":
		c.Evening, err = boolean(v, k)
	case "blocked":
		c.Blocked, err = boolean(v, k)
	case "habit":
		c.Habit, err = boolean(v, k)
	case "origin":
		c.Origin, err = parseOriginPred(v)
	case "estimate":
		c.Estimate, err = parseMinutesPred(v, "estimate", true)
	case "tracked":
		c.Tracked, err = parseMinutesPred(v, "tracked", false)
	case "unchanged":
		var p struct {
			Days *int `json:"days"`
		}
		if strict(v, &p, "condition.unchanged") != nil || p.Days == nil || *p.Days < 1 || *p.Days > MaxDays {
			return fmt.Errorf("condition.unchanged must be {days: 1..%d}", MaxDays)
		}
		c.Unchanged = p.Days
	}
	return err
}

// inOrNotIn reads the one list of an `in` or `not_in` predicate
// (routine-conditions D2): exactly one of them, with at least one id.
func inOrNotIn(in, notIn []string, hasIn, hasNot bool, what, noun string) ([]string, bool, error) {
	if hasIn == hasNot {
		return nil, false, fmt.Errorf(`condition.%s must be "none", {in: [ids]} or {not_in: [ids]}`, what)
	}
	list, key := in, "in"
	if hasNot {
		list, key = notIn, "not_in"
	}
	if len(list) == 0 {
		return nil, false, fmt.Errorf("condition.%s.%s must name at least one %s", what, key, noun)
	}
	if err := checkIDs(list, "condition."+what+"."+key); err != nil {
		return nil, false, err
	}
	return list, hasNot, nil
}

func parseProjectPred(v json.RawMessage) (*ProjectPred, error) {
	if s, ok := word(v); ok {
		if s != "none" {
			return nil, errors.New(`condition.project must be "none", {in: [ids], descendants?} or {not_in: [ids], descendants?}`)
		}
		return &ProjectPred{None: true}, nil
	}
	var p struct {
		In          *[]string `json:"in"`
		NotIn       *[]string `json:"not_in"`
		Descendants bool      `json:"descendants"`
	}
	if err := strict(v, &p, "condition.project"); err != nil {
		return nil, err
	}
	list, not, err := inOrNotIn(listIn(p.In), listIn(p.NotIn), p.In != nil, p.NotIn != nil, "project", "project")
	if err != nil {
		return nil, err
	}
	return &ProjectPred{In: list, Not: not, Descendants: p.Descendants}, nil
}

func listIn[T any](p *[]T) []T {
	if p == nil {
		return nil
	}
	return *p
}

func parseSectionPred(v json.RawMessage) (*SectionPred, error) {
	if s, ok := word(v); ok {
		if s != "none" {
			return nil, errors.New(`condition.section must be "none", {in: [ids]} or {not_in: [ids]}`)
		}
		return &SectionPred{None: true}, nil
	}
	var p struct {
		In    *[]string `json:"in"`
		NotIn *[]string `json:"not_in"`
	}
	if err := strict(v, &p, "condition.section"); err != nil {
		return nil, err
	}
	list, not, err := inOrNotIn(listIn(p.In), listIn(p.NotIn), p.In != nil, p.NotIn != nil, "section", "section")
	if err != nil {
		return nil, err
	}
	return &SectionPred{In: list, Not: not}, nil
}

func parseLabelsPred(v json.RawMessage) (*LabelsPred, error) {
	var p LabelsPred
	if err := strict(v, &p, "condition.labels"); err != nil {
		return nil, err
	}
	if len(p.Any)+len(p.All)+len(p.None) == 0 {
		return nil, errors.New("condition.labels needs any, all or none")
	}
	for name, l := range map[string][]string{"any": p.Any, "all": p.All, "none": p.None} {
		if err := checkIDs(l, "condition.labels."+name); err != nil {
			return nil, err
		}
	}
	return &p, nil
}

func parsePriorityPred(v json.RawMessage) (*PriorityPred, error) {
	var p struct {
		In    *[]int `json:"in"`
		NotIn *[]int `json:"not_in"`
	}
	if err := strict(v, &p, "condition.priority"); err != nil {
		return nil, err
	}
	if (p.In == nil) == (p.NotIn == nil) {
		return nil, errors.New("condition.priority must be {in: [priorities]} or {not_in: [priorities]}")
	}
	list, key := listIn(p.In), "in"
	if p.NotIn != nil {
		list, key = listIn(p.NotIn), "not_in"
	}
	if len(list) == 0 || len(list) > 4 {
		return nil, fmt.Errorf("condition.priority.%s must list 1 to 4 priorities", key)
	}
	for _, x := range list {
		if x < 1 || x > 4 {
			return nil, fmt.Errorf("condition.priority.%s holds priorities from 1 to 4", key)
		}
	}
	return &PriorityPred{In: list, Not: p.NotIn != nil}, nil
}

func parseDatePred(v json.RawMessage, what string, words ...string) (*DatePred, error) {
	if s, ok := word(v); ok {
		if !slices.Contains(words, s) {
			return nil, fmt.Errorf("condition.%s must be one of %v or {within_days}", what, words)
		}
		return &DatePred{Word: s}, nil
	}
	var p struct {
		WithinDays *int `json:"within_days"`
	}
	if err := strict(v, &p, "condition."+what); err != nil || p.WithinDays == nil {
		return nil, fmt.Errorf("condition.%s must be one of %v or {within_days}", what, words)
	}
	if *p.WithinDays < 0 || *p.WithinDays > MaxDays {
		return nil, fmt.Errorf("condition.%s.within_days must be from 0 to %d", what, MaxDays)
	}
	return &DatePred{Word: "within", Within: *p.WithinDays}, nil
}

func parseOriginPred(v json.RawMessage) (*OriginPred, error) {
	if s, ok := word(v); ok {
		if s != "none" {
			return nil, errors.New(`condition.origin must be "none" or {kind}`)
		}
		return &OriginPred{None: true}, nil
	}
	var p struct {
		Kind string `json:"kind"`
	}
	if err := strict(v, &p, "condition.origin"); err != nil || !slices.Contains(origin.Kinds, p.Kind) {
		return nil, fmt.Errorf("condition.origin.kind must be one of %v", origin.Kinds)
	}
	return &OriginPred{Kind: p.Kind}, nil
}

func parseMinutesPred(v json.RawMessage, what string, allowMax bool) (*MinutesPred, error) {
	if s, ok := word(v); ok {
		if s != "none" {
			return nil, fmt.Errorf(`condition.%s must be "none" or {min_minutes}`, what)
		}
		return &MinutesPred{None: true}, nil
	}
	var p struct {
		Min *int `json:"min_minutes"`
		Max *int `json:"max_minutes"`
	}
	if err := strict(v, &p, "condition."+what); err != nil {
		return nil, err
	}
	if (p.Min == nil) == (p.Max == nil) || (p.Max != nil && !allowMax) {
		return nil, fmt.Errorf("condition.%s takes exactly one bound", what)
	}
	for _, x := range []*int{p.Min, p.Max} {
		if x != nil && (*x < 0 || *x > MaxMinutes) {
			return nil, fmt.Errorf("condition.%s minutes must be from 0 to %d", what, MaxMinutes)
		}
	}
	return &MinutesPred{Min: p.Min, Max: p.Max}, nil
}

// Actions is a decoded actions value (spec "Actions"): the on-drop keys plus the
// automation keys. Due is either a word or InDays.
type Actions struct {
	AddLabels    []string
	RemoveLabels []string
	Priority     *int
	Due          *DueAction
	Start        *string
	Section      *SectionAction
	State        *string
	Deadline     *DueAction
	Assignee     *string
	Comment      *string
	Notify       bool
	WebhookID    string
}

// DueAction is a date action: a word (today, tomorrow, next-week, clear) or in N days.
type DueAction struct {
	Word   string
	InDays int
}

// SectionAction moves a task into a project and one of its sections (or none).
type SectionAction struct {
	ProjectID string  `json:"project_id"`
	SectionID *string `json:"section_id"`
}

// OnDropKeys are the keys of a board column's on_drop rule (rule-boards D2).
var OnDropKeys = []string{"add_labels", "remove_labels", "priority", "due", "start", "section", "state"}

// ActionKeys are the keys of an automation rule's actions: the on-drop keys and more.
var ActionKeys = append(slices.Clone(OnDropKeys), "deadline", "assignee", "comment", "notify", "webhook")

// CheckKeys refuses members outside allowed (shared with the on_drop check in internal/sync).
func CheckKeys(m map[string]json.RawMessage, allowed []string, what string) error {
	for k := range m {
		if !slices.Contains(allowed, k) {
			return fmt.Errorf("unknown %s key %q (allowed: %v)", what, k, allowed)
		}
	}
	return nil
}

// ParseActions decodes and checks an actions value: at least one known key.
func ParseActions(raw json.RawMessage) (Actions, error) {
	var a Actions
	m, err := members(raw, "actions")
	if err != nil {
		return a, err
	}
	if len(m) == 0 {
		return a, errors.New("actions must hold at least one action")
	}
	if err := CheckKeys(m, ActionKeys, "action"); err != nil {
		return a, err
	}
	for k, v := range m {
		if err := a.parseAction(k, v); err != nil {
			return a, err
		}
	}
	return a, nil
}

func (a *Actions) parseAction(k string, v json.RawMessage) error {
	switch k {
	case "add_labels", "remove_labels":
		var l []string
		if json.Unmarshal(v, &l) != nil {
			return fmt.Errorf("actions.%s must be a list of label ids", k)
		}
		if err := checkIDs(l, "actions."+k); err != nil {
			return err
		}
		if k == "add_labels" {
			a.AddLabels = l
		} else {
			a.RemoveLabels = l
		}
	case "priority":
		var p int
		if json.Unmarshal(v, &p) != nil || p < 1 || p > 4 {
			return errors.New("actions.priority must be from 1 (highest) to 4 (lowest)")
		}
		a.Priority = &p
	case "due":
		d, err := parseDueAction(v, "due", "today", "tomorrow", "next-week", "clear")
		if err != nil {
			return err
		}
		a.Due = d
	case "deadline":
		d, err := parseDueAction(v, "deadline", "clear")
		if err != nil {
			return err
		}
		a.Deadline = d
	case "start":
		return oneWord(v, "actions.start", &a.Start, "someday", "clear")
	case "state":
		return oneWord(v, "actions.state", &a.State, "complete", "reopen", "wont-do")
	case "assignee":
		return oneWord(v, "actions.assignee", &a.Assignee, "me", "clear")
	case "section":
		var s SectionAction
		if err := strict(v, &s, "actions.section"); err != nil {
			return errors.New(`actions.section must be {"project_id":"…","section_id":"…"|null}`)
		}
		if err := checkID(s.ProjectID, "actions.section.project_id"); err != nil {
			return err
		}
		if s.SectionID != nil {
			if err := checkID(*s.SectionID, "actions.section.section_id"); err != nil {
				return err
			}
		}
		a.Section = &s
	case "comment":
		var c struct {
			Text string `json:"text"`
		}
		if err := strict(v, &c, "actions.comment"); err != nil || c.Text == "" || utf8.RuneCountInString(c.Text) > MaxComment || !utf8.ValidString(c.Text) {
			return fmt.Errorf("actions.comment must be {text} with 1 to %d characters", MaxComment)
		}
		a.Comment = &c.Text
	case "notify":
		var b bool
		if json.Unmarshal(v, &b) != nil || !b {
			return errors.New("actions.notify must be true")
		}
		a.Notify = true
	case "webhook":
		var w struct {
			WebhookID string `json:"webhook_id"`
		}
		if err := strict(v, &w, "actions.webhook"); err != nil {
			return errors.New("actions.webhook must be {webhook_id}")
		}
		if err := checkID(w.WebhookID, "actions.webhook.webhook_id"); err != nil {
			return err
		}
		a.WebhookID = w.WebhookID
	}
	return nil
}

func oneWord(v json.RawMessage, what string, dst **string, allowed ...string) error {
	s, ok := word(v)
	if !ok || !slices.Contains(allowed, s) {
		return fmt.Errorf("%s must be one of %v", what, allowed)
	}
	*dst = &s
	return nil
}

func parseDueAction(v json.RawMessage, what string, words ...string) (*DueAction, error) {
	if s, ok := word(v); ok {
		if !slices.Contains(words, s) {
			return nil, fmt.Errorf("actions.%s must be one of %v or {in_days}", what, words)
		}
		return &DueAction{Word: s}, nil
	}
	var p struct {
		InDays *int `json:"in_days"`
	}
	if err := strict(v, &p, "actions."+what); err != nil || p.InDays == nil {
		return nil, fmt.Errorf("actions.%s must be one of %v or {in_days}", what, words)
	}
	if *p.InDays < 0 || *p.InDays > MaxDays {
		return nil, fmt.Errorf("actions.%s.in_days must be from 0 to %d", what, MaxDays)
	}
	return &DueAction{Word: "in_days", InDays: *p.InDays}, nil
}

// CheckTrigger, CheckCondition and CheckActions are the sync kind checks.
func CheckTrigger(raw json.RawMessage) error { _, err := ParseTrigger(raw); return err }

// CheckCondition checks a non-null condition.
func CheckCondition(raw json.RawMessage) error { _, err := ParseCondition(raw); return err }

// CheckActions checks an actions value.
func CheckActions(raw json.RawMessage) error { _, err := ParseActions(raw); return err }

// CheckNoteTrigger is the API's cross-field check of a note trigger
// (notes-in-routines D2, D3): its condition takes only the project and labels
// predicates, and it needs steps, since actions change tasks. Other triggers
// pass unchanged.
func CheckNoteTrigger(t Trigger, condition json.RawMessage, hasSteps bool) error {
	if !t.IsNote() {
		return nil
	}
	if len(condition) > 0 && !isNullIgnoringSpace(condition) {
		var m map[string]json.RawMessage
		if json.Unmarshal(condition, &m) == nil {
			keys := make([]string, 0, len(m))
			for k := range m {
				keys = append(keys, k)
			}
			slices.Sort(keys)
			for _, k := range keys {
				if !slices.Contains(NoteConditionKeys, k) {
					return fmt.Errorf("condition.%s: a note trigger's condition takes only project and labels", k)
				}
			}
		}
	}
	if !hasSteps {
		return errors.New("a note trigger needs steps: actions change tasks")
	}
	return nil
}
