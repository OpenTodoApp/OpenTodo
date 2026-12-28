package httpapi

import (
	"testing"
	"time"
)

// people-diary 1.2: CRUD on the signed-in user's own moments, 401, 400, 403 and
// 404, and an export that holds them only for the user's own access.
func TestMomentsCollection(t *testing.T) {
	e := ownerEnv(t)
	c := e.bearerClient()
	for _, m := range []string{"GET", "POST"} {
		resp, out := c.do(m, "/api/v1/moments", map[string]any{})
		e.mustStatus(resp, 401, out)
	}
	resp, out := e.do("POST", "/api/v1/people", map[string]any{"name": "Giulia"})
	e.mustStatus(resp, 201, out)
	giulia := []any{out["id"]}
	for name, body := range map[string]map[string]any{
		"no day": {"person_ids": giulia}, "not a day": {"date": "2025-02-30", "person_ids": giulia}, "future": {"date": time.Now().AddDate(0, 0, 3).Format(time.DateOnly), "person_ids": giulia},
		"nobody": {"date": "2025-12-28"}, "empty": {"date": "2025-12-28", "person_ids": []any{}}, "stranger": {"date": "2025-12-28", "person_ids": []any{"someone"}},
		"kind": {"date": "2025-12-28", "person_ids": giulia, "kind": "fax"},
	} {
		if resp, out := e.do("POST", "/api/v1/moments", body); resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Errorf("%s: %d %v", name, resp.StatusCode, out)
		}
	}
	resp, out = e.do("GET", "/api/v1/moments", nil)
	e.mustStatus(resp, 200, out)
	if len(out["moments"].([]any)) != 0 {
		t.Fatalf("a refused moment was stored: %v", out)
	}
	resp, out = e.do("POST", "/api/v1/moments", map[string]any{"date": "2025-12-28", "person_ids": giulia, "text": "Sunday lunch"})
	e.mustStatus(resp, 201, out)
	path := "/api/v1/moments/" + out["id"].(string)
	for _, body := range []map[string]any{{"date": nil}, {"person_ids": []any{}}, {"person_ids": []any{"someone"}}, {"kind": ""}} {
		if resp, out := e.do("PATCH", path, body); resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Errorf("patch %v: %d %v", body, resp.StatusCode, out)
		}
	}
	key := []string{"Idempotency-Key", "lunch"}
	keyed := map[string]any{"date": "2025-12-25", "person_ids": giulia}
	resp, first := e.do("POST", "/api/v1/moments", keyed, key...)
	e.mustStatus(resp, 201, first)
	// Who was there stays, also when they are no longer kept.
	resp, out = e.do("DELETE", "/api/v1/people/"+giulia[0].(string), nil)
	e.mustStatus(resp, 204, out)
	resp, out = e.do("POST", "/api/v1/moments", keyed, key...)
	if resp.StatusCode/100 != 2 || out["id"] != first["id"] {
		t.Fatalf("retry = %d %v, want %v", resp.StatusCode, out, first["id"])
	}
	resp, out = e.do("DELETE", "/api/v1/moments/"+first["id"].(string), nil)
	e.mustStatus(resp, 204, out)
	resp, out = e.do("PATCH", path, map[string]any{"person_ids": giulia, "place": "Bologna"})
	e.mustStatus(resp, 200, out)
	if out["place"] != "Bologna" || out["kind"] != "together" || out["text"] != "Sunday lunch" {
		t.Fatalf("moment = %v", out)
	}

	for _, scope := range []string{"read", "agent", "full"} {
		resp, out := e.do("POST", "/api/v1/tokens", map[string]any{"name": scope, "scope": scope})
		e.mustStatus(resp, 201, out)
		h := bearer(out["secret"].(string))
		resp, out = c.do("GET", path, nil, h...)
		if want := map[bool]int{true: 200, false: 403}[scope == "full"]; resp.StatusCode != want {
			t.Errorf("%s: %d %v", scope, resp.StatusCode, out)
		}
		resp, out = c.do("GET", "/api/v1/export", nil, h...)
		e.mustStatus(resp, 200, out)
		rows, _ := out["moments"].([]any)
		if (len(rows) == 2) != (scope == "full") {
			t.Errorf("%s export: %v", scope, rows)
		}
	}
	resp, out = e.do("DELETE", path, nil)
	e.mustStatus(resp, 204, out)
	resp, out = e.do("GET", path, nil)
	e.mustStatus(resp, 404, out)
}
