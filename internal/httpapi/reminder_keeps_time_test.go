package httpapi

import (
	"testing"
	"time"
)

// reminder-keeps-time: a relative reminder typed as a time of day stays at
// that time when its task's due gets a time, changes it or moves; one without
// at_time keeps following the due; a new offset sent without at_time ends it.
func TestRestDueChangeKeepsTypedTime(t *testing.T) {
	e, _ := pushEnv(t, false)
	e.do("POST", "/api/v1/sync", map[string]any{"device": "devA", "cursor": 0, "ops": []any{}, "tzOffset": 120})
	zone := time.FixedZone("", 7200)
	resp, task := e.do("POST", "/api/v1/tasks", map[string]any{"title": "Tax office", "due": map[string]any{"date": "2027-01-02"}})
	e.mustStatus(resp, 201, task)
	id := task["id"].(string)
	resp, typed := e.do("POST", "/api/v1/reminders", map[string]any{"task_id": id, "kind": "relative", "offset_minutes": 300, "at_time": "14:00"})
	e.mustStatus(resp, 201, typed)
	resp, plain := e.do("POST", "/api/v1/reminders", map[string]any{"task_id": id, "kind": "relative", "offset_minutes": 300})
	e.mustStatus(resp, 201, plain)
	fire := func(r map[string]any) (time.Time, float64) {
		resp, got := e.do("GET", "/api/v1/reminders/"+r["id"].(string), nil)
		e.mustStatus(resp, 200, got)
		return time.UnixMilli(int64(got["fire_at"].(float64))).In(zone), got["offset_minutes"].(float64)
	}
	check := func(step string, r map[string]any, want time.Time) {
		t.Helper()
		if got, off := fire(r); !got.Equal(want) {
			t.Fatalf("%s: fire_at %v (offset %v), want %v", step, got, off, want)
		}
	}
	at := func(day, h, m int) time.Time { return time.Date(2027, 1, day, h, m, 0, 0, zone) }
	check("created", typed, at(2, 14, 0))

	resp, out := e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"due": map[string]any{"date": "2027-01-02", "time": "10:00"}})
	e.mustStatus(resp, 200, out)
	check("due gets a time", typed, at(2, 14, 0))
	check("due gets a time, offset reminder", plain, at(2, 15, 0))
	if _, off := fire(typed); off != 240 {
		t.Fatalf("offset not written again: %v", off)
	}

	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"due": map[string]any{"date": "2027-01-05", "time": "16:30"}})
	e.mustStatus(resp, 200, out)
	check("due moves and changes time", typed, at(5, 14, 0))

	resp, out = e.do("PATCH", "/api/v1/reminders/"+typed["id"].(string), map[string]any{"offset_minutes": -60})
	e.mustStatus(resp, 200, out)
	if out["at_time"] != nil {
		t.Fatalf("at_time kept after a new offset: %v", out["at_time"])
	}
	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"due": map[string]any{"date": "2027-01-05", "time": "18:00"}})
	e.mustStatus(resp, 200, out)
	check("offset reminder after the change", typed, at(5, 17, 0))
}
