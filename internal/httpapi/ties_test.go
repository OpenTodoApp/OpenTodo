package httpapi

import (
	"fmt"
	"testing"
)

// people-orbit D1 and D4: ties, the place, the time zone and the details over HTTP.
func TestPersonTies(t *testing.T) {
	e := ownerEnv(t)
	add := func(name string) string {
		resp, out := e.do("POST", "/api/v1/people", map[string]any{"name": name})
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	giulia, mum := add("Giulia"), add("Mum")
	path := "/api/v1/people/" + giulia + "/ties"
	for _, route := range [][2]string{{"GET", path}, {"PUT", path + "/" + mum}, {"DELETE", path + "/" + mum}} {
		c := e.bearerClient()
		if resp, out := c.do(route[0], route[1], map[string]any{"kind": "parent"}); resp.StatusCode != 401 {
			t.Errorf("anonymous %v: %d %v", route, resp.StatusCode, out)
		}
	}
	resp, out := e.do("PUT", path+"/"+mum, map[string]any{"kind": "parent"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("GET", "/api/v1/people/"+mum+"/ties", nil)
	e.mustStatus(resp, 200, out)
	if got := fmt.Sprint(out["ties"]); got != fmt.Sprintf("[map[kind:child name:Giulia person_id:%s]]", giulia) {
		t.Fatalf("mum's ties = %s", got)
	}
	for name, tc := range map[string]struct {
		to     string
		kind   any
		status int
	}{"no kind": {mum, "", 400}, "blank": {mum, "  ", 400}, "long": {mum, fmt.Sprintf("%041d", 0), 400}, "two lines": {mum, "a\nb", 400}, "herself": {giulia, "friend", 400}, "nobody": {"nobody", "friend", 404}} {
		if resp, out := e.do("PUT", path+"/"+tc.to, map[string]any{"kind": tc.kind}); resp.StatusCode != tc.status {
			t.Errorf("%s: %d %v", name, resp.StatusCode, out)
		}
	}
	for _, body := range []map[string]any{{"lives_in": fmt.Sprintf("%0121d", 0)}, {"timezone": "Lisbon"}, {"timezone": "Local"}, {"card": fmt.Sprintf("%032001d", 0)}, {"details": []any{map[string]any{"label": "", "value": "42"}}}} {
		if resp, out := e.do("PATCH", "/api/v1/people/"+mum, body); resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Errorf("%v: %d %v", body, resp.StatusCode, out)
		}
	}
	resp, out = e.do("PATCH", "/api/v1/people/"+mum, map[string]any{"lives_in": "Bologna", "timezone": "Europe/Rome", "details": []any{map[string]any{"label": "Coffee", "value": "Black"}}})
	e.mustStatus(resp, 200, out)
	for _, scope := range []string{"read", "agent", "full"} {
		resp, out := e.do("POST", "/api/v1/tokens", map[string]any{"name": scope, "scope": scope})
		e.mustStatus(resp, 201, out)
		h := bearer(out["secret"].(string))
		c := e.bearerClient()
		want := map[bool]int{true: 200, false: 403}[scope == "full"]
		if resp, out := c.do("GET", path, nil, h...); resp.StatusCode != want {
			t.Errorf("%s: %d %v", scope, resp.StatusCode, out)
		}
		resp, out = c.do("GET", "/api/v1/export", nil, h...)
		e.mustStatus(resp, 200, out)
		if rows, _ := out["person_ties"].([]any); (len(rows) == 1) != (scope == "full") {
			t.Errorf("%s export: %v", scope, rows)
		}
		if _, has := out["person_touches"]; has != (scope == "full") {
			t.Errorf("%s export has the days in touch: %v", scope, has)
		}
	}
	ben, _ := e.member("ben@example.com", "203.0.113.9")
	resp, out = ben.do("POST", "/api/v1/people", map[string]any{"name": "Ines"})
	e.mustStatus(resp, 201, out)
	for _, p := range [][2]string{{out["id"].(string), mum}, {mum, out["id"].(string)}} {
		if resp, out := ben.do("PUT", "/api/v1/people/"+p[0]+"/ties/"+p[1], map[string]any{"kind": "friend"}); resp.StatusCode != 404 {
			t.Errorf("somebody else's person: %d %v", resp.StatusCode, out)
		}
	}
	resp, out = e.do("DELETE", path+"/"+mum, nil)
	e.mustStatus(resp, 200, out)
	if ties := out["ties"].([]any); len(ties) != 0 {
		t.Fatalf("untied = %v", ties)
	}
}

// What a tie is never reaches an encrypted account's server readable.
func TestPersonTieEncrypted(t *testing.T) {
	e := ownerEnv(t)
	resp, out := e.do("PUT", "/api/v1/encryption/keys", keyRecord(1, 1))
	e.mustStatus(resp, 201, out)
	ids := []string{}
	for _, name := range []string{"A", "B"} {
		resp, out := e.do("POST", "/api/v1/people", map[string]any{"name": name})
		e.mustStatus(resp, 201, out)
		ids = append(ids, out["id"].(string))
	}
	path := "/api/v1/people/" + ids[0] + "/ties"
	if resp, out := e.do("PUT", path+"/"+ids[1], map[string]any{"kind": "friend"}); resp.StatusCode != 409 || errCode(out) != "encryption_enabled" {
		t.Fatalf("tie = %d %v", resp.StatusCode, out)
	}
	if _, out := e.do("GET", path, nil); len(out["ties"].([]any)) != 0 {
		t.Fatalf("stored %v", out)
	}
}
