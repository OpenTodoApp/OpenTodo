package httpapi

import (
	"testing"
	"time"
)

// TestRestSubtaskReminderFollowsParent (OpenSpec change
// subtask-reminders-follow-parent): a relative reminder on an undated subtask
// counts from its parent's due date, moves with it in the same write, follows a
// new parent, and has no firing time once nothing above has a date.
func TestRestSubtaskReminderFollowsParent(t *testing.T) {
	e, _ := pushEnv(t, false)
	e.do("POST", "/api/v1/sync", map[string]any{"device": "devA", "cursor": 0, "ops": []any{}, "tzOffset": 120})
	zone := time.FixedZone("", 7200)
	at := func(y int, m time.Month, d, h int) int64 { return time.Date(y, m, d, h, 0, 0, 0, zone).UnixMilli() }
	create := func(body map[string]any) string {
		resp, out := e.do("POST", "/api/v1/tasks", body)
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	parent := create(map[string]any{"title": "Service the boiler", "due": map[string]any{"date": "2027-12-01", "time": "10:00"}})
	other := create(map[string]any{"title": "Renew the lease", "due": map[string]any{"date": "2027-03-01"}})
	sub := create(map[string]any{"title": "Book the engineer", "parent_id": parent})
	deep := create(map[string]any{"title": "Find the manual", "parent_id": sub})
	resp, rem := e.do("POST", "/api/v1/reminders", map[string]any{"task_id": deep, "kind": "relative", "offset_minutes": -30 * 1440})
	e.mustStatus(resp, 201, rem)
	rid := rem["id"].(string)
	fire := func() any {
		resp, r := e.do("GET", "/api/v1/reminders/"+rid, nil)
		e.mustStatus(resp, 200, r)
		return r["fire_at"]
	}
	want := func(step string, ms int64) {
		t.Helper()
		if got, ok := fire().(float64); !ok || int64(got) != ms {
			t.Fatalf("%s: fire_at = %v, want %d", step, fire(), ms)
		}
	}
	want("created", at(2027, 11, 1, 10))

	resp, out := e.do("PATCH", "/api/v1/tasks/"+parent, map[string]any{"due": map[string]any{"date": "2028-01-05", "time": "10:00"}})
	e.mustStatus(resp, 200, out)
	want("parent moved", at(2027, 12, 6, 10))
	var dueTS, fireTS int64
	_ = e.db.QueryRow(`SELECT ts FROM scope_fields WHERE entity='task' AND entity_id=? AND field='due'`, parent).Scan(&dueTS)
	_ = e.db.QueryRow(`SELECT ts FROM scope_fields WHERE entity='reminder' AND entity_id=? AND field='fire_at'`, rid).Scan(&fireTS)
	if dueTS != fireTS {
		t.Fatalf("parent due ts %d != subtask fire_at ts %d", dueTS, fireTS)
	}

	resp, out = e.do("PATCH", "/api/v1/tasks/"+sub, map[string]any{"due": map[string]any{"date": "2027-12-20"}})
	e.mustStatus(resp, 200, out)
	want("middle dated", at(2027, 11, 20, 9))

	resp, out = e.do("PATCH", "/api/v1/tasks/"+sub, map[string]any{"due": nil, "parent_id": other})
	e.mustStatus(resp, 200, out)
	want("moved under another parent", at(2027, 1, 30, 9))

	resp, out = e.do("PATCH", "/api/v1/tasks/"+other, map[string]any{"due": nil})
	e.mustStatus(resp, 200, out)
	if fire() != nil {
		t.Fatalf("nothing to count from: fire_at = %v", fire())
	}
}
