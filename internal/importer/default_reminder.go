package importer

import (
	"encoding/json"
	"sort"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/defaultreminder"
)

// defaultPrefs are the importing person's default reminders (default-reminders),
// none when they set none.
func (pl *planner) defaultPrefs() defaultreminder.Prefs {
	row, ok := pl.byKind[KindUserPrefs]["me"]
	if !ok {
		return defaultreminder.Prefs{}
	}
	return defaultreminder.ReadPrefs(row)
}

// defaultReminder is the person's default reminder for a task this import
// creates from another app's file (import-default-reminders D1): the rule the
// app applies when a task gets a due date, so a task whose source gave it a
// relative reminder, or that is completed or a habit, gets none. made holds the
// reminders the source gave it.
func (pl *planner) defaultReminder(taskID string, fields []field, made []change) []change {
	prefs := pl.defaultPrefs()
	if !prefs.Set() {
		return nil
	}
	patch := map[string]json.RawMessage{}
	for _, f := range fields {
		patch[f.name] = f.value
	}
	batch := make([]defaultreminder.Change, 0, len(made))
	for _, c := range made {
		if c.entity != KindReminder {
			continue
		}
		p := map[string]json.RawMessage{}
		for _, f := range c.fields {
			p[f.name] = f.value
		}
		batch = append(batch, defaultreminder.Change{ID: c.id, Patch: p})
	}
	plan := defaultreminder.Plan(defaultreminder.Input{
		UserID: pl.st.UserID, TaskID: taskID, Patch: patch, Batch: batch,
		Prefs: prefs, Loc: pl.opts.Location(), Now: pl.now,
	})
	var out []change
	for _, c := range plan {
		fields := quietFields(c.Patch, pl.now)
		if validateFields(KindReminder, c.ID, fields) != nil {
			continue
		}
		out = append(out, change{entity: KindReminder, id: c.ID, fields: fields, created: true})
	}
	return out
}

// quietFields orders a planned default reminder's fields and marks one whose
// firing time is already past dismissed at now, so adding it sends no
// notification (import-default-reminders D2): an import of many overdue tasks,
// or adding reminders to an old import, must not set off a burst of them.
func quietFields(patch map[string]json.RawMessage, now int64) []field {
	var fire int64
	if json.Unmarshal(patch["fire_at"], &fire) == nil && fire > 0 && fire < now {
		patch["dismissed_at"] = raw(now)
	}
	names := make([]string, 0, len(patch))
	for n := range patch {
		names = append(names, n)
	}
	sort.Strings(names)
	out := make([]field, 0, len(names))
	for _, n := range names {
		out = append(out, field{n, patch[n]})
	}
	return out
}

// DefaultReminderPlan is the reminders adding the default reminder to a past
// import's tasks writes (import-default-reminders D3).
type DefaultReminderPlan struct {
	// Tasks is how many tasks get a reminder.
	Tasks int
	// Changes are the reminder ops, field by field, by reminder id.
	Changes []DefaultReminderChange
}

// DefaultReminderChange is one reminder field to write.
type DefaultReminderChange struct {
	ReminderID, Field string
	Value             json.RawMessage
}

// PlanDefaultReminders plans the person's default reminder on each task in
// taskIDs (the tasks one import created) that is still live, open, not a
// habit, has a due date, and has never had a reminder of any kind: a reminder
// the person deleted, or one the source gave it, leaves the task alone (D3).
// tasks and reminders are the person's stored entities, deleted ones included.
func PlanDefaultReminders(userID string, taskIDs map[string]bool, tasks, reminders []map[string]json.RawMessage, prefs defaultreminder.Prefs, loc *time.Location, now int64) DefaultReminderPlan {
	var plan DefaultReminderPlan
	if !prefs.Set() {
		return plan
	}
	hasReminder := map[string]bool{}
	for _, r := range reminders {
		var tid string
		_ = json.Unmarshal(r["task_id"], &tid)
		hasReminder[tid] = true
	}
	for _, t := range tasks {
		var id string
		_ = json.Unmarshal(t["id"], &id)
		if !taskIDs[id] || hasReminder[id] || !isNullRaw(t["deleted_at"]) {
			continue
		}
		// The task is new to the rule: its stored fields are the write that gives it its due.
		changes := defaultreminder.Plan(defaultreminder.Input{UserID: userID, TaskID: id, Patch: t, Prefs: prefs, Loc: loc, Now: now})
		if len(changes) == 0 {
			continue
		}
		plan.Tasks++
		for _, c := range changes {
			for _, f := range quietFields(c.Patch, now) {
				plan.Changes = append(plan.Changes, DefaultReminderChange{ReminderID: c.ID, Field: f.name, Value: f.value})
			}
		}
	}
	return plan
}

func isNullRaw(v json.RawMessage) bool { return len(v) == 0 || string(v) == "null" }
