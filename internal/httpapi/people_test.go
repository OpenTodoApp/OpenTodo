package httpapi

import (
	"fmt"
	"slices"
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

// people D4: the tasks open with a person, and a task put in each group.
func TestPersonTasks(t *testing.T) {
	e := ownerEnv(t)
	c := e.bearerClient()
	id := func(path string, body map[string]any) string {
		resp, out := e.do("POST", path, body)
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	marco, quote := id("/api/v1/people", map[string]any{"name": "Marco"}), id("/api/v1/tasks", map[string]any{"title": "Quote"})
	path := "/api/v1/people/" + marco + "/tasks"
	for _, group := range []string{"waiting", "talk", "about"} {
		resp, out := e.do("PUT", path+"/"+quote, map[string]any{"group": group})
		e.mustStatus(resp, 200, out)
		for name, list := range out["open_tasks"].(map[string]any) {
			if n := len(list.([]any)); (n == 1) != (name == group) {
				t.Fatalf("%s: %s holds %d", group, name, n)
			}
		}
		_, task := e.do("GET", "/api/v1/tasks/"+quote, nil)
		if want := map[bool]string{true: "Marco"}[group == "waiting"]; task["waiting_on"] != want {
			t.Fatalf("%s: waiting_on = %v", group, task["waiting_on"])
		}
	}
	resp, out := e.do("DELETE", path+"/"+quote, nil)
	e.mustStatus(resp, 200, out)
	if n := len(out["open_tasks"].(map[string]any)["about"].([]any)); n != 0 {
		t.Fatalf("after DELETE: %v", out)
	}
	for _, bad := range []struct {
		method, path string
		body         map[string]any
		status       int
	}{
		{"PUT", path + "/" + quote, map[string]any{"group": "friend"}, 400}, {"PUT", path + "/nope", map[string]any{"group": "talk"}, 404},
		{"PUT", "/api/v1/people/nope/tasks/" + quote, map[string]any{"group": "talk"}, 404}, {"GET", "/api/v1/people/nope/tasks", nil, 404},
	} {
		if resp, out := e.do(bad.method, bad.path, bad.body); resp.StatusCode != bad.status {
			t.Errorf("%s %s: %d %v", bad.method, bad.path, resp.StatusCode, out)
		}
	}
	for _, scope := range []string{"read", "agent"} {
		_, tok := e.do("POST", "/api/v1/tokens", map[string]any{"name": scope, "scope": scope})
		for _, m := range []string{"GET", "PUT", "DELETE"} {
			p := path
			if m != "GET" {
				p += "/" + quote
			}
			if resp, out := c.do(m, p, map[string]any{"group": "talk"}, bearer(tok["secret"].(string))...); resp.StatusCode != 403 {
				t.Errorf("%s %s: %d %v", scope, m, resp.StatusCode, out)
			}
		}
	}
}

// people D8: over MCP the people tools exist only while the user's switch and
// the People space are both on, and allow_writes keeps its own value.
func TestPeopleOverMCP(t *testing.T) {
	e, _, secret, _ := agentReady(t)
	resp, out := e.do("POST", "/api/v1/people", map[string]any{"name": "Marco"})
	e.mustStatus(resp, 201, out)
	listed := func() bool {
		_, isErr := e.toolCall(secret, "list_people", map[string]any{})
		if has := slices.Contains(e.toolNames(secret), "list_people"); has == isErr {
			t.Fatalf("listed %v but refused %v", has, isErr)
		}
		return !isErr
	}
	prefs := func(v string, ts int) {
		resp, out := e.do("POST", "/api/v1/sync", map[string]any{"device": "d1", "ops": []map[string]any{
			{"id": fmt.Sprint("pp", ts), "entity": "user_prefs", "entityId": "me", "field": "people", "value": v, "ts": ts, "device": "d1"}}})
		e.mustStatus(resp, 200, out)
	}
	set := func(body map[string]any) map[string]any {
		resp, out := e.do("PUT", "/api/v1/me/agent-access", body)
		e.mustStatus(resp, 200, out)
		return out
	}
	prefs("on", 100)
	if listed() {
		t.Fatal("people are off by default")
	}
	if out := set(map[string]any{"allow_people": true}); out["allow_people"] != true || out["allow_writes"] != true {
		t.Fatalf("access = %v", out)
	}
	if !listed() {
		t.Fatal("allowed, but not listed")
	}
	if out := set(map[string]any{"allow_writes": false}); out["allow_people"] != true {
		t.Fatalf("access = %v", out)
	}
	prefs("off", 200)
	if listed() {
		t.Fatal("the space is off")
	}
	prefs("on", 300)
	set(map[string]any{"allow_people": false})
	if listed() {
		t.Fatal("switched off")
	}
	for _, bad := range []map[string]any{{}, {"allow_people": "yes"}, {"allow_people": nil}, {"other": true}} {
		if resp, out := e.do("PUT", "/api/v1/me/agent-access", bad); resp.StatusCode != 400 {
			t.Errorf("%v: %d %v", bad, resp.StatusCode, out)
		}
	}
}

// people-merge D5: the pairs that may be one, and making two people one.
func TestPeopleMerge(t *testing.T) {
	e := ownerEnv(t)
	id := func(path string, body map[string]any) string {
		resp, out := e.do("POST", path, body)
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	keep, twin := id("/api/v1/people", map[string]any{"name": "Marco Bianchi"}), id("/api/v1/people", map[string]any{"name": "marco bianchi", "about": "Plumber"})
	quote := id("/api/v1/tasks", map[string]any{"title": "Quote"})
	resp, out := e.do("PUT", "/api/v1/people/"+twin+"/tasks/"+quote, map[string]any{"group": "waiting"})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("GET", "/api/v1/people/same", nil)
	e.mustStatus(resp, 200, out)
	if n := len(out["pairs"].([]any)); n != 1 {
		t.Fatalf("pairs = %v", out)
	}
	path := "/api/v1/people/" + keep + "/merge"
	for _, c := range []struct {
		path  string
		other any
		want  int
	}{{path, nil, 400}, {path, keep, 400}, {path, "nope", 404}, {"/api/v1/people/nope/merge", twin, 404}} {
		if resp, out = e.do("POST", c.path, map[string]any{"other": c.other}); resp.StatusCode != c.want {
			t.Errorf("%s with %v: %d %v", c.path, c.other, resp.StatusCode, out)
		}
	}
	resp, out = e.do("POST", path, map[string]any{"other": twin})
	e.mustStatus(resp, 200, out)
	if out["about"] != "Plumber" {
		t.Fatalf("merged = %v", out)
	}
	resp, out = e.do("GET", "/api/v1/people/"+keep+"/tasks", nil)
	e.mustStatus(resp, 200, out)
	if n := len(out["open_tasks"].(map[string]any)["waiting"].([]any)); n != 1 {
		t.Fatalf("tasks = %v", out)
	}
	resp, out = e.do("GET", "/api/v1/people", nil)
	e.mustStatus(resp, 200, out)
	if n := len(out["people"].([]any)); n != 1 {
		t.Fatalf("people = %v", out)
	}
	resp, out = e.do("POST", "/api/v1/tokens", map[string]any{"name": "agent", "scope": "agent"})
	e.mustStatus(resp, 201, out)
	if resp, out = e.bearerClient().do("GET", "/api/v1/people/same", nil, bearer(out["secret"].(string))...); resp.StatusCode != 403 {
		t.Fatalf("agent token: %d %v", resp.StatusCode, out)
	}
}
