package importer

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/defaultreminder"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Default reminders on imported tasks (OpenSpec change import-default-reminders).

const defaultsFile = `{"tasks": [
  {"id": "a", "title": "Dentist", "due": "2030-03-04T10:00:00"},
  {"id": "b", "title": "Taxes", "dueDate": "2030-03-05"},
  {"id": "c", "title": "Old bill", "dueDate": "2026-01-10"},
  {"id": "d", "title": "Call back", "due": "2030-03-06T15:00:00", "reminders": [{"minutes_before": 5}]},
  {"id": "e", "title": "Done already", "dueDate": "2030-03-07", "status": "completed"},
  {"id": "f", "title": "Someday"}
]}`

func defaultsHarness(t *testing.T) *harness {
	h := newHarness(t)
	h.svc.now = func() time.Time { return time.Date(2026, 12, 29, 12, 0, 0, 0, time.UTC) }
	return h
}

func setDefaults(h *harness, ts int64) {
	h.write("phone", ts, "user_prefs", "me", map[string]any{"reminder_default_timed": "-30", "reminder_default_dated": "0"})
}

// remindersByTitle maps each task's title to its reminders.
func remindersByTitle(h *harness) map[string][]opsync.Entity {
	titles := map[string]string{}
	for _, task := range h.list(KindTask, false) {
		titles[task.String("id")] = task.String("title")
	}
	out := map[string][]opsync.Entity{}
	for _, r := range h.list(KindReminder, true) {
		out[titles[r.String("task_id")]] = append(out[titles[r.String("task_id")]], r)
	}
	return out
}

func berlin(t *testing.T, s string) int64 {
	t.Helper()
	loc, _ := time.LoadLocation("Europe/Berlin")
	at, err := time.ParseInLocation("2006-01-02 15:04", s, loc)
	if err != nil {
		t.Fatal(err)
	}
	return at.UnixMilli()
}

// TestImportAddsDefaultReminder: a dated task from another app gets the
// person's default reminder, as a task given a date in the app does.
func TestImportAddsDefaultReminder(t *testing.T) {
	h := defaultsHarness(t)
	setDefaults(h, 1)
	job := h.run(defaultsFile, Options{TimeZone: "Europe/Berlin"})
	if job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	got := remindersByTitle(h)
	dentist := got["Dentist"]
	if len(dentist) != 1 || dentist[0].String("kind") != "relative" || intField(dentist[0], "offset_minutes") != -30 ||
		intField(dentist[0], "fire_at") != berlin(t, "2030-03-04 09:30") || !opsync.IsNull(dentist[0]["dismissed_at"]) {
		t.Fatalf("Dentist reminders = %v", dentist)
	}
	if dentist[0].String("id") != defaultreminder.ID(h.uid, dentist[0].String("task_id")) {
		t.Fatalf("id = %s, want the default reminder's id", dentist[0].String("id"))
	}
	if taxes := got["Taxes"]; len(taxes) != 1 || intField(taxes[0], "fire_at") != berlin(t, "2030-03-05 09:00") {
		t.Fatalf("Taxes reminders = %v", taxes)
	}
	// The source's own reminder stands alone; done and undated tasks get none.
	if call := got["Call back"]; len(call) != 1 || intField(call[0], "offset_minutes") != -5 {
		t.Fatalf("Call back reminders = %v", call)
	}
	if len(got["Done already"]) != 0 || len(got["Someday"]) != 0 {
		t.Fatalf("reminders = %v", got)
	}
}

// TestImportDefaultReminderPastIsQuiet: an overdue task's default reminder is
// created dismissed, so the import sends no notification.
func TestImportDefaultReminderPastIsQuiet(t *testing.T) {
	h := defaultsHarness(t)
	setDefaults(h, 1)
	h.run(defaultsFile, Options{TimeZone: "Europe/Berlin"})
	old := remindersByTitle(h)["Old bill"]
	if len(old) != 1 || intField(old[0], "dismissed_at") != h.svc.now().UnixMilli() {
		t.Fatalf("Old bill reminders = %v", old)
	}
}

// TestImportWithoutDefaultsAddsNone: no default set, no reminder added.
func TestImportWithoutDefaultsAddsNone(t *testing.T) {
	h := defaultsHarness(t)
	h.run(defaultsFile, Options{TimeZone: "Europe/Berlin"})
	if got := h.list(KindReminder, true); len(got) != 1 {
		t.Fatalf("reminders = %v", got)
	}
}

// TestAddDefaultRemindersToPastImport: tasks imported before a default was set
// get it on request; a task whose reminder the person deleted is left alone,
// a second run adds nothing, and undoing the import removes them.
func TestAddDefaultRemindersToPastImport(t *testing.T) {
	h := defaultsHarness(t)
	ctx := context.Background()
	job := h.run(defaultsFile, Options{TimeZone: "Europe/Berlin"})
	// The person removed the reminder of "Call back".
	call := remindersByTitle(h)["Call back"][0]
	h.write("phone", 2, KindReminder, call.String("id"), map[string]any{"deleted_at": 5})
	setDefaults(h, 3)

	n, err := h.svc.AddDefaultReminders(ctx, h.uid, job.ID)
	if err != nil || n != 3 {
		t.Fatalf("added = %d, %v; want Dentist, Taxes and Old bill", n, err)
	}
	got := remindersByTitle(h)
	if r := got["Dentist"]; len(r) != 1 || intField(r[0], "fire_at") != berlin(t, "2030-03-04 09:30") || !opsync.IsNull(r[0]["dismissed_at"]) {
		t.Fatalf("Dentist reminders = %v", r)
	}
	if r := got["Old bill"]; len(r) != 1 || opsync.IsNull(r[0]["dismissed_at"]) {
		t.Fatalf("Old bill reminders = %v", r)
	}
	if r := got["Call back"]; len(r) != 1 || opsync.IsNull(r[0]["deleted_at"]) {
		t.Fatalf("Call back reminders = %v", r)
	}
	if len(got["Done already"]) != 0 || len(got["Someday"]) != 0 {
		t.Fatalf("reminders = %v", got)
	}

	if n, err := h.svc.AddDefaultReminders(ctx, h.uid, job.ID); err != nil || n != 0 {
		t.Fatalf("second run added %d, %v", n, err)
	}
	if _, err := h.svc.Undo(ctx, h.uid, job.ID); err != nil {
		t.Fatal(err)
	}
	if live := h.list(KindReminder, false); len(live) != 0 {
		t.Fatalf("live reminders after undo = %v", live)
	}
}

// TestAddDefaultRemindersOtherUsersJob: another person's import is not found.
func TestAddDefaultRemindersOtherUsersJob(t *testing.T) {
	h := defaultsHarness(t)
	job := h.run(defaultsFile, Options{TimeZone: "Europe/Berlin"})
	h.addUser("u2")
	if _, err := h.svc.AddDefaultReminders(context.Background(), "u2", job.ID); err != ErrNotFound {
		t.Fatalf("err = %v, want ErrNotFound", err)
	}
}

func intField(e opsync.Entity, f string) int64 {
	var n int64
	_ = json.Unmarshal(e[f], &n)
	return n
}
