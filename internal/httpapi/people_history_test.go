package httpapi

import (
	"fmt"
	"strings"
	"testing"
)

// people-history D4: the days in touch over HTTP.
func TestPersonHistory(t *testing.T) {
	e := ownerEnv(t)
	resp, out := e.do("POST", "/api/v1/people", map[string]any{"name": "Marco", "heard_on": "2020-01-01"})
	e.mustStatus(resp, 201, out)
	marco := out["id"].(string)
	path := "/api/v1/people/" + marco + "/history"
	note := func(body map[string]any, status int) string {
		t.Helper()
		resp, out := e.do("POST", path, body)
		e.mustStatus(resp, status, out)
		id, _ := out["id"].(string)
		return id
	}
	history := func() string {
		t.Helper()
		resp, out := e.do("GET", path, nil)
		e.mustStatus(resp, 200, out)
		var got []string
		for _, l := range out["history"].([]any) {
			m := l.(map[string]any)
			got = append(got, fmt.Sprintf("%v %v %v", m["on"], m["how"], m["what"]))
		}
		_, out = e.do("GET", "/api/v1/people/"+marco, nil)
		return fmt.Sprintf("%v: %s", out["heard_on"], strings.Join(got, "; "))
	}
	call := note(map[string]any{"on": "2020-03-01", "how": "call", "what": " The boiler "}, 201)
	if again := note(map[string]any{"on": "2020-03-01", "how": "call", "what": "The boiler"}, 200); again != call {
		t.Fatalf("said twice: %s, then %s", call, again)
	}
	note(map[string]any{"on": "2020-02-01"}, 201)
	if got, want := history(), "2020-03-01: 2020-03-01 call The boiler; 2020-02-01  ; 2020-01-01  "; got != want {
		t.Fatalf("history = %q, want %q", got, want)
	}
	resp, out = e.do("PATCH", path+"/"+call, map[string]any{"on": "2020-01-15", "how": ""})
	e.mustStatus(resp, 200, out)
	if got, want := history(), "2020-02-01: 2020-02-01  ; 2020-01-15  The boiler; 2020-01-01  "; got != want {
		t.Fatalf("moved = %q, want %q", got, want)
	}
	for name, body := range map[string]map[string]any{"no day": {"on": "soon"}, "ahead": {"on": "2999-01-01"}, "how": {"how": "fax"}, "long": {"what": strings.Repeat("a", 281)}, "two lines": {"what": "a\nb"}} {
		for _, at := range [][2]string{{"POST", path}, {"PATCH", path + "/" + call}} {
			if resp, out := e.do(at[0], at[1], body); resp.StatusCode != 400 || errCode(out) != "invalid_input" {
				t.Errorf("%s %s: %d %v", at[0], name, resp.StatusCode, out)
			}
		}
	}
	ben, _ := e.member("ben@example.com", "203.0.113.9")
	routes := [][2]string{{"GET", path}, {"POST", path}, {"PATCH", path + "/" + call}, {"DELETE", path + "/" + call}}
	for _, route := range routes {
		if resp, out := e.bearerClient().do(route[0], route[1], map[string]any{}); resp.StatusCode != 401 {
			t.Errorf("anonymous %v: %d %v", route, resp.StatusCode, out)
		}
		if resp, out := ben.do(route[0], route[1], map[string]any{}); resp.StatusCode != 404 {
			t.Errorf("somebody else's %v: %d %v", route, resp.StatusCode, out)
		}
	}
	for _, scope := range []string{"read", "agent"} {
		resp, out := e.do("POST", "/api/v1/tokens", map[string]any{"name": scope, "scope": scope})
		e.mustStatus(resp, 201, out)
		for _, route := range routes {
			if resp, out := e.bearerClient().do(route[0], route[1], map[string]any{}, bearer(out["secret"].(string))...); resp.StatusCode != 403 {
				t.Errorf("%s %v: %d %v", scope, route, resp.StatusCode, out)
			}
		}
	}
	for _, method := range []string{"PATCH", "DELETE"} {
		if resp, out := e.do(method, path+"/none", map[string]any{}); resp.StatusCode != 404 {
			t.Errorf("%s of no line: %d %v", method, resp.StatusCode, out)
		}
	}
	resp, out = e.do("DELETE", path+"/"+call, nil)
	e.mustStatus(resp, 200, out)
	if got, want := history(), "2020-02-01: 2020-02-01  ; 2020-01-01  "; got != want {
		t.Fatalf("deleted = %q, want %q", got, want)
	}
}

// How and what about never reach an encrypted account's server readable; the day may.
func TestPersonHistoryEncrypted(t *testing.T) {
	e := ownerEnv(t)
	resp, out := e.do("PUT", "/api/v1/encryption/keys", keyRecord(1, 1))
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/people", map[string]any{"name": "A"})
	e.mustStatus(resp, 201, out)
	path := "/api/v1/people/" + out["id"].(string) + "/history"
	resp, out = e.do("POST", path, map[string]any{"on": "2020-01-01"})
	e.mustStatus(resp, 201, out)
	line := path + "/" + out["id"].(string)
	for _, body := range []map[string]any{{"how": "call"}, {"what": "The boiler"}} {
		for _, at := range [][2]string{{"POST", path}, {"PATCH", line}} {
			if resp, out := e.do(at[0], at[1], body); resp.StatusCode != 409 || errCode(out) != "encryption_enabled" {
				t.Errorf("%v %v = %d %v", at, body, resp.StatusCode, out)
			}
		}
	}
	resp, out = e.do("PATCH", line, map[string]any{"on": "2020-01-02"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("DELETE", line, nil)
	e.mustStatus(resp, 200, out)
}
