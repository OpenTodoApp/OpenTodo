package httpapi

import (
	"testing"
)

// people 2.3: CRUD on the signed-in user's own people, 401, 400, 404, and the
// tokens that do not reach them.
func TestPeopleCollection(t *testing.T) {
	e := ownerEnv(t)
	c := e.bearerClient()
	resp, out := c.do("GET", "/api/v1/people", nil)
	e.mustStatus(resp, 401, out)
	resp, out = c.do("POST", "/api/v1/people", map[string]any{"name": "Marco"})
	e.mustStatus(resp, 401, out)

	for _, body := range []map[string]any{{"name": ""}, {"nickname": "M"}, {"name": "Marco", "ways": []any{map[string]any{"kind": "fax", "label": "", "value": "1"}}}} {
		resp, out = e.do("POST", "/api/v1/people", body)
		if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Fatalf("%v: %d %v", body, resp.StatusCode, out)
		}
	}
	resp, out = e.do("GET", "/api/v1/people", nil)
	e.mustStatus(resp, 200, out)
	if n := len(out["people"].([]any)); n != 0 {
		t.Fatalf("a refused person was stored: %v", out)
	}

	resp, out = e.do("POST", "/api/v1/people", map[string]any{"name": "Marco", "pinned": true,
		"ways": []any{map[string]any{"kind": "phone", "label": "", "value": "+49 30 5550 142"}}})
	e.mustStatus(resp, 201, out)
	path := "/api/v1/people/" + out["id"].(string)
	resp, out = e.do("PATCH", path, map[string]any{"name": " "})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("empty name: %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("PATCH", path, map[string]any{"remember": "Allergic to nuts"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("GET", path, nil)
	e.mustStatus(resp, 200, out)
	if out["name"] != "Marco" || out["remember"] != "Allergic to nuts" || len(out["ways"].([]any)) != 1 {
		t.Fatalf("person = %v", out)
	}

	token := func(body map[string]any) []string {
		resp, out := e.do("POST", "/api/v1/tokens", body)
		e.mustStatus(resp, 201, out)
		return bearer(out["secret"].(string))
	}
	full := token(map[string]any{"name": "full", "scope": "full"})
	resp, out = c.do("GET", path, nil, full...)
	e.mustStatus(resp, 200, out)
	// AI tools hold read and agent tokens: neither lists, reads nor exports people.
	for _, scope := range []string{"read", "agent"} {
		h := token(map[string]any{"name": scope, "scope": scope})
		for _, p := range []string{"/api/v1/people", path} {
			resp, out = c.do("GET", p, nil, h...)
			if resp.StatusCode != 403 || errCode(out) != "insufficient_scope" {
				t.Fatalf("%s GET %s: %d %v", scope, p, resp.StatusCode, out)
			}
		}
		for _, m := range []string{"POST", "PATCH", "DELETE"} {
			p := path
			if m == "POST" {
				p = "/api/v1/people"
			}
			if resp, out = c.do(m, p, map[string]any{"name": "X"}, h...); resp.StatusCode != 403 {
				t.Fatalf("%s %s: %d %v", scope, m, resp.StatusCode, out)
			}
		}
		resp, out = c.do("GET", "/api/v1/export", nil, h...)
		e.mustStatus(resp, 200, out)
		if out["people"] != nil || out["person_links"] != nil {
			t.Fatalf("%s export holds people", scope)
		}
	}
	// A full token limited to one workspace sees none of them.
	resp, out = e.do("POST", "/api/v1/workspaces", map[string]any{"name": "Work"})
	e.mustStatus(resp, 201, out)
	limited := token(map[string]any{"name": "work", "scope": "full", "workspaces": []string{out["id"].(string)}})
	resp, out = c.do("GET", "/api/v1/people", nil, limited...)
	e.mustStatus(resp, 200, out)
	if n := len(out["people"].([]any)); n != 0 {
		t.Fatalf("limited token lists %v", out)
	}
	for _, m := range []string{"GET", "PATCH", "DELETE"} {
		if resp, out = c.do(m, path, map[string]any{"name": "X"}, limited...); resp.StatusCode != 404 {
			t.Fatalf("limited %s: %d %v", m, resp.StatusCode, out)
		}
	}
	if resp, out = c.do("POST", "/api/v1/people", map[string]any{"name": "X"}, limited...); resp.StatusCode < 400 {
		t.Fatalf("limited token created a person: %v", out)
	}

	resp, out = e.do("GET", "/api/v1/export", nil)
	e.mustStatus(resp, 200, out)
	if len(out["people"].([]any)) != 1 || len(out["person_links"].([]any)) != 0 {
		t.Fatalf("export people = %v, links = %v", out["people"], out["person_links"])
	}
	// Someone else's person reads as missing.
	ben, _ := e.member("ben@example.com", "203.0.113.9")
	if resp, out = ben.do("GET", path, nil); resp.StatusCode != 404 || errCode(out) != "not_found" {
		t.Fatalf("ben reads ada's person: %d %v", resp.StatusCode, out)
	}
	resp, out = e.do("DELETE", path, nil)
	e.mustStatus(resp, 204, out)
	resp, out = e.do("GET", path, nil)
	if resp.StatusCode != 404 || errCode(out) != "not_found" {
		t.Fatalf("deleted person: %d %v", resp.StatusCode, out)
	}
}
