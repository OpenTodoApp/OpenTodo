package httpapi

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/calsync/calsynctest"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// TestCalendarConnectionReadOnly (OpenSpec change calsync-read-only): "Write
// tasks into: None" shows the account's calendars and never writes to it; it
// cannot be combined with a target or with event edits.
func TestCalendarConnectionReadOnly(t *testing.T) {
	e, _ := calsyncEnv(t)
	calsyncOn(t, e)
	allowPrivateTargets(t, e)
	cal := calsynctest.New()
	t.Cleanup(cal.Close)
	resp, out := e.do("POST", "/api/v1/calendar-sync/connections", map[string]any{"server_url": cal.URL, "username": "me", "password": "app-pass"})
	e.mustStatus(resp, 201, out)
	id := connOf(out)["id"].(string)
	work := cal.CalendarURL("work")
	path := "/api/v1/calendar-sync/connections/" + id

	anon := newClientAt(e, "10.9.9.12")
	if resp, out := anon.do("PATCH", path, map[string]any{"read_only": true}); resp.StatusCode != 401 || errCode(out) != "unauthorized" {
		t.Fatalf("anonymous = %d %v", resp.StatusCode, out)
	}
	if resp, out := e.do("PATCH", path, map[string]any{"read_only": true, "target": work}); resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("both = %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("PATCH", path, map[string]any{"read_only": true, "read": []string{work}})
	e.mustStatus(resp, 200, out)
	if c := connOf(out); c["read_only"] != true || c["target"] != "" || c["state"] != "pending" {
		t.Fatalf("read-only = %v", c)
	}
	if resp, out := e.do("PATCH", path, map[string]any{"edit_events": true}); resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("edit events = %d %v", resp.StatusCode, out)
	}

	ownerID := userIDOf(t, e)
	tomorrow := time.Now().AddDate(0, 0, 1).Format("2006-01-02")
	op := func(field string, v any) opsync.Op {
		b, _ := json.Marshal(v)
		return opsync.Op{ID: "ro-" + field, Entity: "task", EntityID: "task-1", Field: field, Value: b, TS: time.Now().UnixMilli(), Device: "phone"}
	}
	if _, err := e.sync.ApplyStrict(context.Background(), ownerID, []opsync.Op{op("title", "Write report"), op("due", map[string]string{"date": tomorrow, "time": "09:00"})}); err != nil {
		t.Fatal(err)
	}
	stamp := strings.ReplaceAll(tomorrow, "-", "")
	cal.Put("work", "meeting.ics", "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:meeting\r\nSUMMARY:Team meeting\r\nDTSTART:"+stamp+"T120000Z\r\nDTEND:"+stamp+"T130000Z\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n")
	resp, out = e.do("POST", path+"/sync", nil)
	e.mustStatus(resp, 200, out)
	if out["ok"] != true || connOf(out)["state"] != "ok" {
		t.Fatalf("sync = %v", out)
	}
	for _, m := range []string{"PUT", "DELETE", "POST", "PATCH", "MOVE", "PROPPATCH"} {
		if n := cal.Count(m); n != 0 {
			t.Fatalf("%d %s requests reached the calendar", n, m)
		}
	}
	resp, out = e.do("GET", "/api/v1/calendar-feeds/events?from="+tomorrow+"&to="+tomorrow, nil)
	e.mustStatus(resp, 200, out)
	if evs := out["events"].([]any); len(evs) != 1 || evs[0].(map[string]any)["summary"] != "Team meeting" {
		t.Fatalf("events = %v", out)
	}
	var n int
	e.db.QueryRow(`SELECT COUNT(*) FROM audit_events WHERE name = 'calendar_connection.updated' AND details LIKE '%read_only%' AND details NOT LIKE '%app-pass%'`).Scan(&n)
	if n != 1 {
		t.Fatalf("%d audit events naming read_only", n)
	}
	// Choosing a calendar ends it.
	resp, out = e.do("PATCH", path, map[string]any{"target": work})
	e.mustStatus(resp, 200, out)
	if c := connOf(out); c["read_only"] != false || c["target"] != work {
		t.Fatalf("after a target = %v", c)
	}
}
