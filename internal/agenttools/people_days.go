package agenttools

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/persons"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/zoned"
)

// Reminders of a person's days (OpenSpec change people-day-reminders, D4).

const minutesPerDay = 1440

var escapeName = strings.NewReplacer(`\`, `\\`, "[", `\[`, "]", `\]`)

// dayReminder is one reminder as the API lists it.
type dayReminder struct {
	Label  string `json:"label"`
	Days   int    `json:"days_before"`
	TaskID string `json:"task_id"`
}

// dayRows are the tasks of a person's days, each with its relative reminder,
// nil when the user took it off.
func (r *Registry) dayRows(ctx context.Context, userID string, b *persons.Book, snap *snapshot, person string) ([]persons.DayTask, map[string]opsync.Entity, error) {
	all, err := r.liveReminders(ctx, userID, snap)
	if err != nil {
		return nil, nil, err
	}
	of := map[string]opsync.Entity{}
	for _, rem := range all {
		if id := rem.String("task_id"); rem.String("kind") == "relative" && of[id] == nil {
			of[id] = rem
		}
	}
	return slices.DeleteFunc(b.DayTasks(snap.tasks), func(d persons.DayTask) bool { return d.Person != person }), of, nil
}

// planDay sets the reminder of the day of p called label to days before it: the
// yearly task it has, else a new one.
func (r *Registry) planDay(ctx context.Context, c Caller, b *persons.Book, p opsync.Entity, label string, days int) (ChangeSet, error) {
	if days < 0 || days > persons.MaxDaysBefore {
		return nil, argErr(fmt.Sprintf("days_before: must be 0 to %d", persons.MaxDaysBefore))
	}
	next := slices.DeleteFunc(persons.Coming(p, r.userDay(ctx, c.UserID)), func(n persons.Next) bool {
		return n.Label != label || (label == "") != (n.Kind == "birthday")
	})
	if len(next) == 0 {
		return nil, argErr("label: they have no such day that comes round")
	}
	snap, err := r.load(ctx, c.UserID)
	if err != nil {
		return nil, err
	}
	person, now := p.String("id"), stamp()
	rows, reminders, err := r.dayRows(ctx, c.UserID, b, snap, person)
	if err != nil {
		return nil, err
	}
	reminder := func(task opsync.Entity) Change {
		offset := raw(-days * minutesPerDay)
		fire := zoned.RelativeFireAt(zoned.DecodeDue(task["due"]), offset, r.zone(ctx, c.UserID))
		var at int64
		// A moment that has passed waits for next year: nothing is due the minute it is set.
		passed := nullRaw
		if json.Unmarshal(fire, &at) == nil && at <= r.now().UnixMilli() {
			passed = raw(now)
		}
		patch := map[string]json.RawMessage{"kind": raw("relative"), "offset_minutes": offset, "fire_at": fire, "delivered_at": passed, "dismissed_at": passed}
		if had := reminders[task.String("id")]; had != nil {
			return Change{Entity: "reminder", EntityID: had.String("id"), Patch: patch, Base: base(had, patch)}
		}
		patch["task_id"], patch["created_at"], patch["deleted_at"] = task["id"], raw(now), nullRaw
		return Change{Entity: "reminder", EntityID: ids.New(), Create: true, Patch: patch}
	}
	var cs ChangeSet
	for _, d := range rows {
		if d.Label != label {
			continue
		}
		if had := reminders[d.Task.String("id")]; had == nil || had.Number("offset_minutes") != float64(-days*minutesPerDay) {
			cs = append(cs, reminder(d.Task))
		}
	}
	if slices.ContainsFunc(rows, func(d persons.DayTask) bool { return d.Label == label }) {
		return cs, nil
	}
	item := map[string]any{"title": persons.DayTitle(p.String("name"), label), "due": map[string]any{"date": next[0].On}, "recurrence": "every year",
		"description": "[" + escapeName.Replace(p.String("name")) + "](?person=" + person + ")"}
	// Where the user keeps the others: they may have moved them out of the Inbox.
	for _, d := range b.DayTasks(snap.tasks) {
		if pid := d.Task.String("project_id"); snap.projects[pid] != nil && opsync.CanWrite(snap.role(pid), "task", "title") {
			item["project_id"] = pid
			break
		}
	}
	plan, err := r.planCreateTasks(ctx, c, args{"items": raw([]any{item})}, nil)
	if err != nil {
		return nil, err
	}
	made := plan.Changes[0]
	task := opsync.Entity(made.Patch)
	row := opsync.Entity{"id": raw(made.EntityID), "due": task["due"]}
	link := map[string]json.RawMessage{"person_id": raw(person), "task_id": raw(made.EntityID), "role": raw(persons.Day), "name": raw(label), "created_at": raw(now), "deleted_at": nullRaw}
	return append(plan.Changes, reminder(row), Change{Entity: "person_link", EntityID: ids.NameID("person-link", person+":"+made.EntityID), Create: true, Patch: link}), nil
}

// remindArg reads update_person's remind: a day and how long before it.
func (a args) remindArg() (label string, days int, has bool, err error) {
	if !a.present("remind") {
		return "", 0, false, nil
	}
	var in struct {
		Label string `json:"label"`
		Days  *int   `json:"days_before"`
	}
	if json.Unmarshal(a["remind"], &in) != nil || in.Days == nil {
		return "", 0, false, argErr("remind: must be {label, days_before}, days_before a whole number of days")
	}
	return in.Label, *in.Days, true, nil
}

// The user's own requests (/api/v1/people/{id}/reminders): neither a private
// person nor a project kept away from assistants is hidden.
func (r *Registry) ownDays(ctx context.Context, userID, person string) (*Registry, *persons.Book, opsync.Entity, error) {
	direct := *r
	direct.exclusions = nil
	b, err := direct.book(ctx, userID)
	if err != nil {
		return nil, nil, nil, err
	}
	p := b.Person(person)
	if p == nil {
		return nil, nil, nil, notFound("person", []string{person})
	}
	return &direct, b, p, nil
}

// PersonReminders lists the reminders of a person's days.
func (r *Registry) PersonReminders(ctx context.Context, userID, person string) (map[string]any, error) {
	direct, b, _, err := r.ownDays(ctx, userID, person)
	if err != nil {
		return nil, err
	}
	snap, err := direct.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	rows, reminders, err := direct.dayRows(ctx, userID, b, snap, person)
	if err != nil {
		return nil, err
	}
	out := []dayReminder{}
	for _, d := range rows {
		if rem := reminders[d.Task.String("id")]; rem != nil {
			out = append(out, dayReminder{d.Label, int(-rem.Number("offset_minutes")) / minutesPerDay, d.Task.String("id")})
		}
	}
	return map[string]any{"reminders": out}, nil
}

// PlanPersonReminder sets the reminder of a day, or with nil days takes it and
// its task away.
func (r *Registry) PlanPersonReminder(ctx context.Context, userID, person, label string, days *int) (ChangeSet, error) {
	direct, b, p, err := r.ownDays(ctx, userID, person)
	if err != nil {
		return nil, err
	}
	if days != nil {
		return direct.planDay(ctx, Caller{UserID: userID, Scope: "full"}, b, p, label, *days)
	}
	snap, err := direct.load(ctx, userID)
	if err != nil {
		return nil, err
	}
	rows, _, err := direct.dayRows(ctx, userID, b, snap, person)
	if err != nil {
		return nil, err
	}
	var cs ChangeSet
	for _, d := range rows {
		if d.Label == label {
			patch := map[string]json.RawMessage{"deleted_at": raw(stamp())}
			cs = append(cs, Change{Entity: "task", EntityID: d.Task.String("id"), Patch: patch, Base: base(d.Task, patch)})
		}
	}
	return cs, nil
}
