package httpapi

import (
	"testing"
)

// goals 1.3: authenticated CRUD on /api/v1/goals and /api/v1/goal_metric_entries,
// unauthenticated 401, and invalid date range 400.
func TestGoalsCollection(t *testing.T) {
	e := newEnv(t, true)

	// Unauthenticated request is rejected with 401.
	resp, out := e.do("GET", "/api/v1/goals", nil)
	e.mustStatus(resp, 401, out)

	resp, out = e.do("POST", "/api/v1/auth/register", map[string]string{"email": "g@example.com", "name": "G", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)

	// Invalid date range (target_date < start_date) returns 400.
	resp, out = e.do("POST", "/api/v1/goals", map[string]any{
		"title":       "Half marathon",
		"start_date":  "2026-06-01",
		"target_date": "2026-05-01",
	})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("bad dates: %d %v", resp.StatusCode, out)
	}

	// Create goal.
	resp, out = e.do("POST", "/api/v1/goals", map[string]any{
		"title":           "Run a half marathon",
		"start_date":      "2026-01-01",
		"target_date":     "2026-06-30",
		"pinned_to_today": true,
	})
	e.mustStatus(resp, 201, out)
	gid := out["id"].(string)

	// List goals.
	resp, out = e.do("GET", "/api/v1/goals", nil)
	e.mustStatus(resp, 200, out)
	if n := len(out["goals"].([]any)); n != 1 {
		t.Fatalf("goals count = %d", n)
	}

	// Patch goal with invalid target_date fails.
	resp, out = e.do("PATCH", "/api/v1/goals/"+gid, map[string]any{"target_date": "2025-12-31"})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("bad patch: %d %v", resp.StatusCode, out)
	}

	// Create metric entry.
	resp, out = e.do("POST", "/api/v1/goal_metric_entries", map[string]any{
		"goal_id": gid,
		"date":    "2026-03-01",
		"value":   10.5,
		"note":    "First 10k",
	})
	e.mustStatus(resp, 201, out)

	// Delete goal (tombstone).
	resp, out = e.do("DELETE", "/api/v1/goals/"+gid, nil)
	e.mustStatus(resp, 204, out)
}
