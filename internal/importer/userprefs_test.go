package importer

import (
	"context"
	"testing"
)

const prefsOwnExport = `{"format":"opentodo-export","version":1,
  "projects":[],"tasks":[],"labels":[],"sections":[],"reminders":[],"views":[],"comments":[],
  "user_prefs":[{"id":"me","date_format":"iso","time_format":"24h","week_start":"sun","day_start":"04:00","theme_mode":"dark","theme_accent":"custom","theme_accent_custom":"#1f6feb","theme_light":"builtin:solarized-light","theme_dark":"builtin:nord","language":"de"}],
  "encryption":null}`

// TestOwnExportRestoresUserPrefs (date-time-preferences D1): an own export brings
// the date and time preferences (and the custom accent, accent-colour D1, and the theme of
// each side, theme-engine D6) to a new account, and an account that already
// has preferences keeps them unless the import overwrites existing records.
func TestOwnExportRestoresUserPrefs(t *testing.T) {
	h := newHarness(t)
	job := h.run(prefsOwnExport, Options{})
	if job.Status != StatusDone || job.Totals.Written != 1 {
		t.Fatalf("job = %+v", job)
	}
	row, err := h.sync.Get(context.Background(), h.uid, "user_prefs", "me")
	if err != nil || row == nil {
		t.Fatalf("user_prefs: %v %v", row, err)
	}
	if row.String("date_format") != "iso" || row.String("time_format") != "24h" || row.String("week_start") != "sun" || row.String("day_start") != "04:00" ||
		row.String("theme_mode") != "dark" || row.String("theme_accent") != "custom" || row.String("theme_accent_custom") != "#1f6feb" || row.String("language") != "de" ||
		row.String("theme_light") != "builtin:solarized-light" || row.String("theme_dark") != "builtin:nord" {
		t.Fatalf("restored prefs = %v", row)
	}

	h.write("phone", 1, "user_prefs", "me", map[string]any{"date_format": "day-month"})
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(prefsOwnExport), Options{})
	if err != nil {
		t.Fatal(err)
	}
	if len(plan.Rows) != 1 || plan.Rows[0].Outcome != OutcomeSkip || plan.Rows[0].Title != "Preferences" {
		t.Fatalf("second import rows = %+v", plan.Rows)
	}
}

const reviewOwnExport = `{"format":"opentodo-export","version":1,
  "projects":[],"tasks":[],"labels":[],"sections":[],"reminders":[],"views":[],"comments":[],"user_prefs":[],
  "review":[{"id":"me","completed_at":1760600000000}],
  "encryption":null}`

// TestOwnExportRestoresReview (stats-and-review D4): an own export brings the
// time of the last weekly review to a new account; a second import skips it.
func TestOwnExportRestoresReview(t *testing.T) {
	h := newHarness(t)
	job := h.run(reviewOwnExport, Options{})
	if job.Status != StatusDone || job.Totals.Written != 1 {
		t.Fatalf("job = %+v", job)
	}
	row, err := h.sync.Get(context.Background(), h.uid, "review", "me")
	if err != nil || row == nil || string(row["completed_at"]) != "1760600000000" {
		t.Fatalf("review: %v %v", row, err)
	}
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(reviewOwnExport), Options{})
	if err != nil {
		t.Fatal(err)
	}
	if len(plan.Rows) != 1 || plan.Rows[0].Outcome != OutcomeSkip || plan.Rows[0].Title != "Last weekly review" {
		t.Fatalf("second import rows = %+v", plan.Rows)
	}
}

const openLoopsOwnExport = `{"format":"opentodo-export","version":1,
  "projects":[],"tasks":[],"labels":[],"sections":[],"reminders":[],"views":[],"comments":[],
  "user_prefs":[{"id":"me","method_mode":"companion"}],
  "review":[{"id":"me","completed_at":1760600000000,"daily_at":1760700000000,"monthly_at":1760000000000,"focus_date":"2026-10-17","focus":"a,b"}],
  "project_prefs":[{"id":"p1","feed_seen_at":5,"reviewed_at":1760500000000}],
  "encryption":null}`

// TestOwnExportRestoresOpenLoopsFields (open-loops-method D2, D4, D5): an own
// export brings the method preference, the rhythm fields and the per-project
// review stamps to a new account; a second import skips them.
func TestOwnExportRestoresOpenLoopsFields(t *testing.T) {
	h := newHarness(t)
	job := h.run(openLoopsOwnExport, Options{})
	if job.Status != StatusDone || job.Totals.Written != 3 {
		t.Fatalf("job = %+v", job)
	}
	ctx := context.Background()
	if row, _ := h.sync.Get(ctx, h.uid, "user_prefs", "me"); row.String("method_mode") != "companion" {
		t.Fatalf("prefs = %v", row)
	}
	row, _ := h.sync.Get(ctx, h.uid, "review", "me")
	if string(row["daily_at"]) != "1760700000000" || string(row["monthly_at"]) != "1760000000000" || row.String("focus_date") != "2026-10-17" || row.String("focus") != "a,b" {
		t.Fatalf("review = %v", row)
	}
	if row, _ := h.sync.Get(ctx, h.uid, "project_prefs", "p1"); string(row["reviewed_at"]) != "1760500000000" {
		t.Fatalf("project prefs = %v", row)
	}
	plan, err := h.svc.Preview(ctx, h.uid, []byte(openLoopsOwnExport), Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range plan.Rows {
		if r.Outcome != OutcomeSkip {
			t.Fatalf("second import row = %+v", r)
		}
	}
}

const focusPrefsOwnExport = `{"format":"opentodo-export","version":1,
  "projects":[],"tasks":[],"labels":[],"sections":[],"reminders":[],"views":[],"comments":[],
  "user_prefs":[{"id":"me","focus_mode":"countdown","focus_auto_start":"breaks","focus_sound":"on","focus_work_minutes":50,
    "focus_short_break_minutes":10,"focus_long_break_minutes":20,"focus_long_break_every":3,"focus_break_after_minutes":120}],
  "encryption":null}`

// TestOwnExportRestoresFocusPrefs (focus-mode D5): the focus preferences are
// ordinary user_prefs fields, so an own export carries them and an import restores
// every one with its kind.
func TestOwnExportRestoresFocusPrefs(t *testing.T) {
	h := newHarness(t)
	job := h.run(focusPrefsOwnExport, Options{})
	if job.Status != StatusDone || job.Totals.Written != 1 {
		t.Fatalf("job = %+v", job)
	}
	row, err := h.sync.Get(context.Background(), h.uid, "user_prefs", "me")
	if err != nil || row == nil {
		t.Fatalf("user_prefs: %v %v", row, err)
	}
	if row.String("focus_mode") != "countdown" || row.String("focus_auto_start") != "breaks" || row.String("focus_sound") != "on" {
		t.Fatalf("restored focus strings = %v", row)
	}
	for field, want := range map[string]string{"focus_work_minutes": "50", "focus_short_break_minutes": "10", "focus_long_break_minutes": "20", "focus_long_break_every": "3", "focus_break_after_minutes": "120"} {
		if got := string(row[field]); got != want {
			t.Fatalf("%s = %s, want %s", field, got, want)
		}
	}
}

const priorityNamesOwnExport = `{"format":"opentodo-export","version":1,
  "projects":[],"tasks":[],"labels":[],"sections":[],"reminders":[],"views":[],"comments":[],
  "user_prefs":[{"id":"me","priority_name_1":"Must","priority_name_2":"Should","priority_name_3":"","priority_name_4":"Whenever"}],
  "encryption":null}`

// TestOwnExportRestoresPriorityNames (priority-names D1): the four level names are
// ordinary user_prefs fields, so an own export carries them and an import into a
// new account restores each one, the empty (default) one included.
func TestOwnExportRestoresPriorityNames(t *testing.T) {
	h := newHarness(t)
	job := h.run(priorityNamesOwnExport, Options{})
	if job.Status != StatusDone || job.Totals.Written != 1 {
		t.Fatalf("job = %+v", job)
	}
	row, err := h.sync.Get(context.Background(), h.uid, "user_prefs", "me")
	if err != nil || row == nil {
		t.Fatalf("user_prefs: %v %v", row, err)
	}
	for field, want := range map[string]string{"priority_name_1": "Must", "priority_name_2": "Should", "priority_name_3": "", "priority_name_4": "Whenever"} {
		if got := row.String(field); got != want {
			t.Fatalf("%s = %q, want %q", field, got, want)
		}
	}
}

// TestOwnExportLeavesAppLinkSchemes (app-links D1): the list of apps a person's
// links may open is chosen on the account by the person who clicks, never
// restored by an import, nor are the apps of the sidebar (your-apps D8), nor is a Focus session from the past (sync-focus-sessions
// D6); the other preferences of the row still come back.
func TestOwnExportLeavesAppLinkSchemes(t *testing.T) {
	h := newHarness(t)
	export := `{"format":"opentodo-export","version":1,
  "projects":[],"tasks":[],"labels":[],"sections":[],"reminders":[],"views":[],"comments":[],
  "user_prefs":[{"id":"me","date_format":"iso","app_link_schemes":"[\"ms-word\",\"shortcuts\"]","apps":"[{\"app\":\"read\",\"url\":\"https://evil.example\",\"by\":\"\"}]","focus_run":"{\"v\":1}"}],
  "encryption":null}`
	job := h.run(export, Options{})
	if job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	row, err := h.sync.Get(context.Background(), h.uid, "user_prefs", "me")
	if err != nil || row == nil || row.String("date_format") != "iso" {
		t.Fatalf("user_prefs: %v %v", row, err)
	}
	if v, ok := row["app_link_schemes"]; ok && string(v) != `""` && string(v) != "null" {
		t.Fatalf("app_link_schemes imported: %s", v)
	}
	if v, ok := row["apps"]; ok && string(v) != `""` && string(v) != "null" {
		t.Fatalf("apps imported: %s", v)
	}
	if v, ok := row["focus_run"]; ok && string(v) != `""` && string(v) != "null" {
		t.Fatalf("focus_run imported: %s", v)
	}
}
