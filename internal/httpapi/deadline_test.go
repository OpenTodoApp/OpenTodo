package httpapi

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/recurrence"
)

// TestTaskDeadlineREST covers the REST side of deadlines (OpenSpec change
// deadlines, task 1.4): the field is created and patched through the schema
// path independently of due, invalid values are refused with invalid_input and
// leave it unchanged, and it is part of the export.
func TestTaskDeadlineREST(t *testing.T) {
	e := newEnv(t, false)
	resp, out := e.do("POST", "/api/v1/auth/register", map[string]string{"email": "o@example.com", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Tax return", "due": map[string]any{"date": "2026-11-02"}, "deadline": "2026-11-06"})
	e.mustStatus(resp, 201, out)
	id := out["id"].(string)
	if out["deadline"] != "2026-11-06" {
		t.Fatalf("created deadline = %v", out["deadline"])
	}

	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"due": map[string]any{"date": "2026-11-03"}})
	e.mustStatus(resp, 200, out)
	if out["deadline"] != "2026-11-06" {
		t.Fatalf("deadline after due edit = %v", out["deadline"])
	}
	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"deadline": "2026-11-12"})
	e.mustStatus(resp, 200, out)

	for _, bad := range []any{"next friday", "2026-02-30", "2026-11-06T10:00", map[string]any{"date": "2026-11-06"}, 20261106} {
		resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"deadline": bad})
		e.mustStatus(resp, 400, out)
		if code := out["error"].(map[string]any)["code"]; code != "invalid_input" {
			t.Fatalf("deadline %v: code %v", bad, code)
		}
	}
	resp, out = e.do("GET", "/api/v1/tasks/"+id, nil)
	e.mustStatus(resp, 200, out)
	if out["deadline"] != "2026-11-12" {
		t.Fatalf("deadline after rejected writes = %v", out["deadline"])
	}

	resp, out = e.do("GET", "/api/v1/export", nil)
	e.mustStatus(resp, 200, out)
	tasks, _ := out["tasks"].([]any)
	if len(tasks) != 1 || tasks[0].(map[string]any)["deadline"] != "2026-11-12" {
		t.Fatalf("export tasks = %v", tasks)
	}

	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"deadline": nil})
	e.mustStatus(resp, 200, out)
	if out["deadline"] != nil {
		t.Fatalf("cleared deadline = %v", out["deadline"])
	}
}

// TestRestDeadlineMovesDeadlineReminders: a deadline reminder created over REST
// fires at 09:00 on the deadline plus its offset, follows a REST deadline edit
// with the same timestamp, ignores due edits, and has no firing time once the
// deadline is cleared (OpenSpec change deadlines, design D5).
func TestRestDeadlineMovesDeadlineReminders(t *testing.T) {
	e, _ := pushEnv(t, false)
	e.do("POST", "/api/v1/sync", map[string]any{"device": "devA", "cursor": 0, "ops": []any{}, "tzOffset": 120})
	zone := time.FixedZone("", 7200)
	resp, task := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Tax return", "due": map[string]any{"date": "2026-11-02"}, "deadline": "2026-11-06"})
	e.mustStatus(resp, 201, task)
	id := task["id"].(string)
	resp, rem := e.do("POST", "/api/v1/reminders", map[string]any{"task_id": id, "kind": "deadline", "offset_minutes": -1440})
	e.mustStatus(resp, 201, rem)
	rid := rem["id"].(string)
	if want := time.Date(2026, 11, 5, 9, 0, 0, 0, zone).UnixMilli(); int64(rem["fire_at"].(float64)) != want {
		t.Fatalf("created fire_at = %v, want %d", rem["fire_at"], want)
	}

	resp, out := e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"due": map[string]any{"date": "2026-11-03"}})
	e.mustStatus(resp, 200, out)
	resp, rem = e.do("GET", "/api/v1/reminders/"+rid, nil)
	e.mustStatus(resp, 200, rem)
	if want := time.Date(2026, 11, 5, 9, 0, 0, 0, zone).UnixMilli(); int64(rem["fire_at"].(float64)) != want {
		t.Fatalf("fire_at after due edit = %v, want %d", rem["fire_at"], want)
	}

	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"deadline": "2026-11-12"})
	e.mustStatus(resp, 200, out)
	resp, rem = e.do("GET", "/api/v1/reminders/"+rid, nil)
	e.mustStatus(resp, 200, rem)
	if want := time.Date(2026, 11, 11, 9, 0, 0, 0, zone).UnixMilli(); int64(rem["fire_at"].(float64)) != want {
		t.Fatalf("fire_at after deadline edit = %v, want %d", rem["fire_at"], want)
	}
	var deadlineTS, fireTS int64
	_ = e.db.QueryRow(`SELECT ts FROM scope_fields WHERE entity='task' AND field='deadline'`).Scan(&deadlineTS)
	_ = e.db.QueryRow(`SELECT ts FROM scope_fields WHERE entity='reminder' AND entity_id=? AND field='fire_at'`, rid).Scan(&fireTS)
	if deadlineTS != fireTS {
		t.Fatalf("deadline ts %d != fire_at ts %d", deadlineTS, fireTS)
	}

	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"deadline": nil})
	e.mustStatus(resp, 200, out)
	resp, rem = e.do("GET", "/api/v1/reminders/"+rid, nil)
	e.mustStatus(resp, 200, rem)
	if rem["fire_at"] != nil || rem["deleted_at"] != nil {
		t.Fatalf("after clearing the deadline: %v", rem)
	}
}

// TestCaldavDeadlineRoundTrip: a client's DTSTART and DUE become the due date
// and the deadline as ops, are served back with DUE as a date, an unchanged
// round trip writes nothing, and a deadline-only task survives a client edit
// (OpenSpec change deadlines, design D6).
func TestCaldavDeadlineRoundTrip(t *testing.T) {
	e, c := davSetup(t)
	c.must("PUT", c.cal("inbox")+"t1.ics", vtodoBody("t1", "SUMMARY:Report", "DTSTART:20261013T090000", "DUE:20261017T170000"), 201)
	task := e.task("t1")
	if d := task["due"].(map[string]any); d["date"] != "2026-10-13" || d["time"] != "09:00" || task["deadline"] != "2026-10-17" {
		t.Fatalf("task %v", task)
	}
	if strings.Contains(fmt.Sprint(task["ical_extra"]), "DTSTART") {
		t.Fatalf("mapped DTSTART kept as client data: %v", task["ical_extra"])
	}
	if e.caldavOps("t1")["deadline"] != 1 {
		t.Fatalf("deadline op: %v", e.caldavOps("t1"))
	}
	_, ics := c.must("GET", c.cal("inbox")+"t1.ics", "", 200)
	for _, want := range []string{"DTSTART:20261013T090000\r\n", "DUE;VALUE=DATE:20261017\r\n"} {
		if !strings.Contains(ics, want) {
			t.Fatalf("GET lacks %q:\n%s", want, ics)
		}
	}
	before := fmt.Sprint(e.caldavOps("t1"))
	c.must("PUT", c.cal("inbox")+"t1.ics", ics, 204)
	if fmt.Sprint(e.caldavOps("t1")) != before {
		t.Fatal("identical PUT wrote ops")
	}

	// A deadline-only task is served as DUE alone; the client's edit keeps it a deadline.
	resp, out := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Renew passport", "deadline": "2026-11-20"})
	e.mustStatus(resp, 201, out)
	id := out["id"].(string)
	_, ics = c.must("GET", c.cal("inbox")+id+".ics", "", 200)
	if !strings.Contains(ics, "DUE;VALUE=DATE:20261120\r\n") || strings.Contains(ics, "DTSTART") {
		t.Fatalf("deadline only:\n%s", ics)
	}
	c.must("PUT", c.cal("inbox")+id+".ics", strings.Replace(ics, "SUMMARY:Renew passport", "SUMMARY:Renew passports", 1), 204)
	if got := e.task(id); got["deadline"] != "2026-11-20" || got["due"] != nil || got["title"] != "Renew passports" {
		t.Fatalf("after client edit: %v", got)
	}
	// Equal DTSTART and DUE set the due date only; the deadline, which the
	// shape does not name, is kept (caldav-interop "Inbound date shapes").
	c.must("PUT", c.cal("inbox")+id+".ics", vtodoBody(id, "SUMMARY:Renew passports", "DTSTART;VALUE=DATE:20261101", "DUE;VALUE=DATE:20261101"), 204)
	if got := e.task(id); got["deadline"] != "2026-11-20" || got["due"].(map[string]any)["date"] != "2026-11-01" {
		t.Fatalf("equal pair: %v", got)
	}
}

// TestRestRecurringCompletionShiftsDeadline: completing a recurring task over
// REST moves the series' deadline by the due delta and the record keeps the
// old one (OpenSpec change deadlines, design D8).
func TestRestRecurringCompletionShiftsDeadline(t *testing.T) {
	e := newEnv(t, false)
	resp, out := e.do("POST", "/api/v1/auth/register", map[string]string{"email": "o@example.com", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Weekly report", "due": map[string]any{"date": "2026-10-12"}, "deadline": "2026-10-14", "recurrence": "every monday"})
	e.mustStatus(resp, 201, out)
	id := out["id"].(string)
	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"completed_at": time.Now().UnixMilli()})
	e.mustStatus(resp, 200, out)
	due := out["due"].(map[string]any)["date"].(string)
	if due == "2026-10-12" {
		t.Fatalf("series did not move: %v", out)
	}
	if want := recurrence.ShiftDate("2026-10-14", "2026-10-12", due); out["deadline"] != want {
		t.Fatalf("deadline = %v, want %s (due %s)", out["deadline"], want, due)
	}
	resp, out = e.do("GET", "/api/v1/export", nil)
	e.mustStatus(resp, 200, out)
	found := false
	for _, x := range out["tasks"].([]any) {
		r := x.(map[string]any)
		if r["series_id"] == id {
			found = true
			if r["deadline"] != "2026-10-14" {
				t.Fatalf("record deadline = %v", r["deadline"])
			}
		}
	}
	if !found {
		t.Fatalf("no occurrence record in %v", out["tasks"])
	}
}

// TestCaldavDeadlineBeforeDue: a deadline that would put DUE before DTSTART is
// not served (issue #2984); the task is served with DTSTART equal to DUE, and
// a client sending it back keeps the deadline, the due date, its reminders and
// no stored DTSTART.
func TestCaldavDeadlineBeforeDue(t *testing.T) {
	e, c := davSetup(t)
	for _, tc := range []struct {
		due  map[string]any
		want []string
	}{
		{map[string]any{"date": "2026-12-20", "time": "18:00"}, []string{"DUE:20261220T180000\r\n", "DTSTART:20261220T180000\r\n"}},
		{map[string]any{"date": "2026-12-20"}, []string{"DUE;VALUE=DATE:20261220\r\n", "DTSTART;VALUE=DATE:20261220\r\n"}},
		{map[string]any{"date": "2026-12-18", "time": "18:00"}, []string{"DUE:20261218T180000\r\n", "DTSTART:20261218T180000\r\n"}},
	} {
		resp, out := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Report", "due": tc.due, "deadline": "2026-12-18"})
		e.mustStatus(resp, 201, out)
		id := out["id"].(string)
		resp, rem := e.do("POST", "/api/v1/reminders", map[string]any{"task_id": id, "kind": "relative", "offset_minutes": -30})
		e.mustStatus(resp, 201, rem)
		_, ics := c.must("GET", c.cal("inbox")+id+".ics", "", 200)
		for _, want := range tc.want {
			if !strings.Contains(ics, want) {
				t.Fatalf("%v: GET lacks %q:\n%s", tc.due, want, ics)
			}
		}
		if strings.Count(ics, "DUE") != 1 || strings.Count(ics, "DTSTART") != 1 {
			t.Fatalf("%v: one DUE and one DTSTART:\n%s", tc.due, ics)
		}
		c.must("PUT", c.cal("inbox")+id+".ics", ics, 204)
		if ops := e.caldavOps(id); len(ops) != 0 {
			t.Fatalf("%v: unchanged PUT wrote %v", tc.due, ops)
		}
		if ops := e.caldavOps(rem["id"].(string)); len(ops) != 0 {
			t.Fatalf("%v: unchanged alarm wrote %v", tc.due, ops)
		}
		// A client moving the task moves the due date only.
		moved := strings.ReplaceAll(ics, "20261220", "20261221")
		moved = strings.ReplaceAll(moved, "20261218T", "20261221T")
		c.must("PUT", c.cal("inbox")+id+".ics", moved, 204)
		got := e.task(id)
		if got["deadline"] != "2026-12-18" || got["due"].(map[string]any)["date"] != "2026-12-21" || strings.Contains(fmt.Sprint(got["ical_extra"]), "DTSTART") {
			t.Fatalf("%v: after move: %v", tc.due, got)
		}
		if r := e.reminders(id); len(r) != 1 || r[0]["kind"] != "relative" {
			t.Fatalf("%v: reminders %v", tc.due, r)
		}
	}
}
