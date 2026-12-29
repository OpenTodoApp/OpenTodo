package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"testing"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The person's apps (OpenSpec change your-apps, "Apps read the list and add themselves").

func (e *env) newAppToken(scope string, workspaces ...string) (id, secret string) {
	e.t.Helper()
	body := map[string]any{"name": "App", "scope": scope}
	if workspaces != nil {
		body["workspaces"] = workspaces
	}
	resp, out := e.do("POST", "/api/v1/tokens", body)
	e.mustStatus(resp, 201, out)
	return out["token"].(map[string]any)["id"].(string), out["secret"].(string)
}

func (e *env) prefValue(field string) string {
	e.t.Helper()
	p, err := e.sync.Get(context.Background(), e.userID(), "user_prefs", "me")
	if err != nil {
		e.t.Fatal(err)
	}
	if p == nil {
		return ""
	}
	return opsync.StringOf(p[field])
}

func (e *env) appList(c *env, headers ...string) string {
	e.t.Helper()
	resp, out := c.do("GET", "/api/v1/apps", nil, headers...)
	e.mustStatus(resp, 200, out)
	s := ""
	for _, a := range out["apps"].([]any) {
		m := a.(map[string]any)
		if len(m) != 2 {
			e.t.Fatalf("an entry says more than its app and address: %v", m)
		}
		s += fmt.Sprintf("%v %v;", m["app"], m["url"])
	}
	return s
}

func TestAppsAddThemselves(t *testing.T) {
	e := ownerEnv(t)
	resp, out := e.do("POST", "/api/v1/workspaces", map[string]any{"name": "Home"})
	e.mustStatus(resp, 201, out)
	home := out["id"].(string)
	_, family := e.newAppToken("full", home)
	readID, read := e.newAppToken("full")
	c := e.bearerClient()
	put := func(secret, app, url string) {
		t.Helper()
		resp, out := c.do("PUT", "/api/v1/apps/self", map[string]any{"app": app, "url": url}, bearer(secret)...)
		e.mustStatus(resp, 200, out)
	}
	before := e.appList(e)

	// Family's token is limited to one workspace: its entry is all it may write.
	put(family, "family", "https://family.example/")
	if got := e.appList(c, bearer(family)...); got != before+"family https://family.example;" {
		t.Fatalf("Family reads %q", got)
	}
	resp, out = c.do("POST", "/api/v1/sync", map[string]any{"device": "d", "cursor": 0, "ops": []any{}}, bearer(family)...)
	if resp.StatusCode != 403 || errCode(out) != "token_restricted" {
		t.Fatalf("sync with Family's token = %d %v", resp.StatusCode, out)
	}

	put(read, "read", "https://read.example")
	stored := e.prefValue("apps")
	ops := demoRows(t, e, `SELECT COUNT(*) FROM ops`)
	put(read, "read", "https://read.example")
	if e.prefValue("apps") != stored || demoRows(t, e, `SELECT COUNT(*) FROM ops`) != ops {
		t.Fatal("the same address again wrote an operation")
	}
	put(read, "read", "https://books.example")
	if got := e.appList(e); got != before+"family https://family.example;read https://books.example;" {
		t.Fatalf("after a new address: %q", got)
	}

	// Its own entry only, and none is fine too.
	resp, out = c.do("DELETE", "/api/v1/apps/self", nil, bearer(family)...)
	e.mustStatus(resp, 204, out)
	resp, out = c.do("DELETE", "/api/v1/apps/self", nil, bearer(family)...)
	e.mustStatus(resp, 204, out)
	if got := e.appList(e); got != before+"read https://books.example;" {
		t.Fatalf("after Family left: %q", got)
	}

	// Revoking the token drops its app.
	resp, out = e.do("DELETE", "/api/v1/tokens/"+readID, nil)
	e.mustStatus(resp, 204, out)
	if got := e.appList(e); got != before {
		t.Fatalf("after the token was revoked: %q", got)
	}
}

func TestAppsRemovedStaysRemoved(t *testing.T) {
	e := ownerEnv(t)
	before := e.appList(e)
	off := fieldOps("user_prefs", "me", map[string]json.RawMessage{"apps": mustJSON(`[{"app":"family","url":"https://family.example","by":"old","off":true}]`)}, time.Now().UnixMilli())
	if _, err := e.sync.ApplyStrict(context.Background(), e.userID(), off); err != nil {
		t.Fatal(err)
	}
	id, secret := e.newAppToken("full")
	resp, out := e.bearerClient().do("PUT", "/api/v1/apps/self", map[string]any{"app": "family", "url": "https://family.example"}, bearer(secret)...)
	e.mustStatus(resp, 200, out)
	if got := e.appList(e); got != before {
		t.Fatalf("a removed app is back: %q", got)
	}
	resp, out = e.do("DELETE", "/api/v1/tokens/"+id, nil)
	e.mustStatus(resp, 204, out)
	if len(opsync.ParseApps(e.prefValue("apps"))) != 1 {
		t.Fatal("the removed entry was forgotten")
	}
}

func TestAppsRefusals(t *testing.T) {
	e := ownerEnv(t)
	_, full := e.newAppToken("full")
	_, agent := e.newAppToken("agent")
	_, readOnly := e.newAppToken("read")
	c := e.bearerClient()
	good := map[string]any{"app": "read", "url": "https://read.example"}
	for _, x := range []struct {
		name, method string
		body         any
		headers      []string
		status       int
		code         string
	}{
		{"not signed in", "GET", nil, nil, 401, "unauthorized"},
		{"not signed in, writing", "PUT", good, nil, 401, "unauthorized"},
		{"an agent token", "PUT", good, bearer(agent), 403, "insufficient_scope"},
		{"a read token", "PUT", good, bearer(readOnly), 403, "insufficient_scope"},
		{"an agent token, removing", "DELETE", nil, bearer(agent), 403, "insufficient_scope"},
		{"not a web address", "PUT", map[string]any{"app": "read", "url": "ftp://read.example"}, bearer(full), 400, "invalid_input"},
		{"a script", "PUT", map[string]any{"app": "read", "url": "javascript:alert(1)"}, bearer(full), 400, "invalid_input"},
		{"not an app", "PUT", map[string]any{"app": "<b>", "url": "https://read.example"}, bearer(full), 400, "invalid_input"},
	} {
		path := "/api/v1/apps/self"
		if x.method == "GET" {
			path = "/api/v1/apps"
		}
		resp, out := c.do(x.method, path, x.body, x.headers...)
		if resp.StatusCode != x.status || errCode(out) != x.code || out["apps"] != nil {
			t.Errorf("%s = %d %v", x.name, resp.StatusCode, out)
		}
	}
	for _, method := range []string{"PUT", "DELETE"} {
		resp, out := e.do(method, "/api/v1/apps/self", good)
		if resp.StatusCode != 403 || errCode(out) != "token_required" {
			t.Errorf("a browser session, %s = %d %v", method, resp.StatusCode, out)
		}
	}
	if v := e.prefValue("apps"); v != "" {
		t.Fatalf("a refused write changed the list: %s", v)
	}
}

// The way in for a limited token is one field wide (design D3).
func TestAppsWriteReachesNothingElse(t *testing.T) {
	e := ownerEnv(t)
	ctx := opsync.WithAppsWrite(opsync.WithReach(context.Background(), []string{"w"}))
	op := func(entity, field string) []opsync.Op {
		return []opsync.Op{{ID: "op-" + field, Entity: entity, EntityID: "me", Field: field, Value: mustJSON("x"), TS: 1, Device: "d"}}
	}
	if _, err := e.sync.ApplyStrict(ctx, e.userID(), op("user_prefs", "favourites")); err == nil {
		t.Fatal("another preference was written")
	}
	if _, err := e.sync.ApplyStrict(opsync.WithReach(context.Background(), []string{"w"}), e.userID(), op("user_prefs", "apps")); err == nil {
		t.Fatal("the list was written without the route")
	}
	if _, err := e.sync.ApplyStrict(ctx, e.userID(), op("user_prefs", "apps")); err != nil {
		t.Fatal(err)
	}
}

func TestAppsOnADemo(t *testing.T) {
	e, _ := newDemoServer(t).visitor()
	resp, out := e.do("GET", "/api/v1/apps", nil)
	e.mustStatus(resp, 200, out)
	for _, method := range []string{"PUT", "DELETE"} {
		resp, out := e.do(method, "/api/v1/apps/self", map[string]any{"app": "read", "url": "https://read.example"})
		if resp.StatusCode != 403 || errCode(out) != "demo_restricted" {
			t.Errorf("%s on a demo = %d %v", method, resp.StatusCode, out)
		}
	}
}
