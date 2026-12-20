package httpapi

import "testing"

// TestTaskStartTimeREST covers the REST side of start times (OpenSpec change
// start-time): the field is created and patched through the schema path, invalid
// values are refused with invalid_input and leave it unchanged, and it can be cleared.
func TestTaskStartTimeREST(t *testing.T) {
	e := newEnv(t, false)
	resp, out := e.do("POST", "/api/v1/auth/register", map[string]string{"email": "o@example.com", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/tasks", map[string]any{"title": "Call the bank", "start": "2026-11-02", "start_time": "09:00"})
	e.mustStatus(resp, 201, out)
	id := out["id"].(string)
	if out["start"] != "2026-11-02" || out["start_time"] != "09:00" {
		t.Fatalf("created start = %v %v", out["start"], out["start_time"])
	}
	for _, bad := range []any{"9am", "24:00", "2026-11-02T09:00", 900} {
		resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"start_time": bad})
		e.mustStatus(resp, 400, out)
		if code := out["error"].(map[string]any)["code"]; code != "invalid_input" {
			t.Fatalf("start_time %v: code %v", bad, code)
		}
	}
	resp, out = e.do("GET", "/api/v1/tasks/"+id, nil)
	e.mustStatus(resp, 200, out)
	if out["start_time"] != "09:00" {
		t.Fatalf("start_time after rejected writes = %v", out["start_time"])
	}
	resp, out = e.do("PATCH", "/api/v1/tasks/"+id, map[string]any{"start_time": nil})
	e.mustStatus(resp, 200, out)
	if out["start_time"] != nil {
		t.Fatalf("cleared start_time = %v", out["start_time"])
	}
}
