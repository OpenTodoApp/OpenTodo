package httpapi

import (
	"fmt"
	"reflect"
	"testing"
)

// TestMeFavourites (OpenSpec change me-favourites): GET /api/v1/me carries the
// account's favourites as stored, in order, and an empty list when there are
// none; a token limited to chosen workspaces does not get them.
func TestMeFavourites(t *testing.T) {
	e := newEnv(t, false)
	resp, out := e.do("POST", "/api/v1/auth/register", map[string]string{"email": "o@example.com", "password": "correct horse battery"})
	e.mustStatus(resp, 201, out)
	expect := func(when string, want []any, hdr ...string) {
		t.Helper()
		c := e
		if len(hdr) > 0 {
			c = e.bearerClient()
		}
		resp, out := c.do("GET", "/api/v1/me", nil, hdr...)
		e.mustStatus(resp, 200, out)
		if !reflect.DeepEqual(out["favourites"], want) {
			t.Fatalf("%s: favourites = %#v, want %#v", when, out["favourites"], want)
		}
	}
	expect("never pinned", []any{})
	resp, out = e.do("POST", "/api/v1/workspaces", map[string]any{"name": "Work"})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/tokens", map[string]any{"name": "Work only", "scope": "full", "workspaces": []any{out["id"]}})
	e.mustStatus(resp, 201, out)
	limited := bearer(out["secret"].(string))
	resp, out = e.do("POST", "/api/v1/tokens", map[string]any{"name": "Companion", "scope": "read"})
	e.mustStatus(resp, 201, out)
	read := bearer(out["secret"].(string))
	for i, c := range []struct {
		stored string
		want   []any
	}{
		{"project:p1,label:l1,view:v1,note:n1,list:waiting", []any{"project:p1", "label:l1", "view:v1", "note:n1", "list:waiting"}},
		{"label:l1,project:p1", []any{"label:l1", "project:p1"}},
		{" project:p1, ,junk,later:x1,project:p1", []any{"project:p1", "later:x1"}},
		{"", []any{}},
	} {
		resp, out := e.do("POST", "/api/v1/sync", map[string]any{"device": "d1", "ops": []map[string]any{
			{"id": fmt.Sprintf("fav%d", i), "entity": "user_prefs", "entityId": "me", "field": "favourites", "value": c.stored, "ts": 100 + i, "device": "d1"}}})
		e.mustStatus(resp, 200, out)
		expect(fmt.Sprintf("stored %q", c.stored), c.want)
		expect(fmt.Sprintf("stored %q, read token", c.stored), c.want, read...)
		resp, out = e.bearerClient().do("GET", "/api/v1/me", nil, limited...)
		e.mustStatus(resp, 200, out)
		if f, ok := out["favourites"]; ok {
			t.Fatalf("a token limited to a workspace gets favourites = %v", f)
		}
	}
}
