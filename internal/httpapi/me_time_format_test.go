package httpapi

import "testing"

// TestMeTimeFormat (OpenSpec change me-time-format): GET /api/v1/me carries
// the account's time format, "system" until one is chosen, and an unknown
// stored value reads as "system".
func TestMeTimeFormat(t *testing.T) {
	e := newEnv(t, false)
	resp, out := e.do("POST", "/api/v1/auth/register", map[string]string{"email": "o@example.com", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)
	meTimeFormat := func() any {
		t.Helper()
		resp, out := e.do("GET", "/api/v1/me", nil)
		e.mustStatus(resp, 200, out)
		return out["time_format"]
	}
	if got := meTimeFormat(); got != "system" {
		t.Fatalf("before any choice: time_format = %v", got)
	}
	for i, c := range []struct{ stored, want string }{{"12h", "12h"}, {"24h", "24h"}, {"system", "system"}, {"36h", "system"}} {
		resp, out := e.do("POST", "/api/v1/sync", map[string]any{"device": "d1", "ops": []map[string]any{
			{"id": "tf" + c.stored, "entity": "user_prefs", "entityId": "me", "field": "time_format", "value": c.stored, "ts": 100 + i, "device": "d1"}}})
		e.mustStatus(resp, 200, out)
		if got := meTimeFormat(); got != c.want {
			t.Fatalf("stored %q: time_format = %v, want %q", c.stored, got, c.want)
		}
	}
}
