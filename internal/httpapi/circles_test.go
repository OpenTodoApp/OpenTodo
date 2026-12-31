package httpapi

import "testing"

// people-in-touch 1.3: CRUD on the signed-in user's own circles, 401, 400, 403
// and 404, a person's circles, and an export that holds them only for the
// user's own access.
func TestCirclesCollection(t *testing.T) {
	e := ownerEnv(t)
	c := e.bearerClient()
	for _, m := range []string{"GET", "POST"} {
		resp, out := c.do(m, "/api/v1/circles", map[string]any{})
		e.mustStatus(resp, 401, out)
	}
	for name, body := range map[string]map[string]any{"no name": {"every": 7}, "empty": {"name": " "}, "every": {"name": "Family", "every": "week"}} {
		if resp, out := e.do("POST", "/api/v1/circles", body); resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Errorf("%s: %d %v", name, resp.StatusCode, out)
		}
	}
	resp, out := e.do("POST", "/api/v1/circles", map[string]any{"name": "Family", "every": 7})
	e.mustStatus(resp, 201, out)
	family := out["id"].(string)
	path := "/api/v1/circles/" + family
	resp, out = e.do("PATCH", path, map[string]any{"every": 14})
	e.mustStatus(resp, 200, out)
	if out["name"] != "Family" || out["every"] != 14.0 {
		t.Fatalf("circle = %v", out)
	}

	resp, out = e.do("POST", "/api/v1/people", map[string]any{"name": "Mum", "circle_ids": []any{family}, "heard_on": "2026-12-20",
		"dates": []any{map[string]any{"kind": "birthday", "label": "", "date": "--01-05"}}, "gifts": "A book"})
	e.mustStatus(resp, 201, out)
	mum := "/api/v1/people/" + out["id"].(string)
	for _, body := range []map[string]any{{"circle_ids": []any{"someone's"}}, {"dates": []any{map[string]any{"kind": "other", "label": "", "date": "--01-05"}}}, {"heard_on": "soon"}, {"heard_on": "2999-01-01"}, {"every": -1}, {"every": 1.5}, {"every": 4000}, {"every": "7"}, {"died_on": "once"}, {"died_on": "--05-03"}, {"archived": "yes"}} {
		if resp, out := e.do("PATCH", mum, body); resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Errorf("patch %v: %d %v", body, resp.StatusCode, out)
		}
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
		rows, _ := out["circles"].([]any)
		if (len(rows) == 1) != (scope == "full") {
			t.Errorf("%s export: %v", scope, rows)
		}
	}
	resp, out = e.do("DELETE", path, nil)
	e.mustStatus(resp, 204, out)
	resp, out = e.do("GET", path, nil)
	e.mustStatus(resp, 404, out)
	// The person stays, and may keep the id of the circle that is gone.
	resp, out = e.do("PATCH", mum, map[string]any{"circle_ids": []any{family}})
	e.mustStatus(resp, 200, out)
}
