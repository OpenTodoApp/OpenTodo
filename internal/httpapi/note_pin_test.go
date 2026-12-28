package httpapi

import "testing"

// Pinning a note through REST (OpenSpec change notes-sheets, D8): the caller's
// own mark, at the end of their Favourites, written once; refused for a read
// token, an unknown note and a note in the Trash.
func TestPinNoteRoute(t *testing.T) {
	e := ownerEnv(t)
	create := func(title string) string {
		resp, out := e.do("POST", "/api/v1/notes", map[string]any{"title": title, "pinned": true})
		e.mustStatus(resp, 201, out)
		if out["pinned"] != false {
			t.Fatalf("a create does not pin: %v", out)
		}
		return out["id"].(string)
	}
	wifi, trip := create("Wi-Fi"), create("Trip")
	e.syncOps("devA", rop("f1", "user_prefs", "me", "favourites", "project:p1,note:"+trip, 1))

	resp, out := e.do("PUT", "/api/v1/notes/"+wifi+"/pin", nil)
	e.mustStatus(resp, 200, out)
	if out["id"] != wifi || out["pinned"] != true || out["body_version"] == nil {
		t.Fatalf("pinned: %v", out)
	}
	// Twice: nothing new is written.
	before := countOps(t, e)
	resp, out = e.do("PUT", "/api/v1/notes/"+wifi+"/pin", nil)
	e.mustStatus(resp, 200, out)
	if after := countOps(t, e); after != before {
		t.Fatalf("a second pin wrote ops: %d → %d", before, after)
	}
	prefs, err := e.sync.Get(t.Context(), e.userID(), "user_prefs", "me")
	if err != nil || prefs.String("favourites") != "project:p1,note:"+trip+",note:"+wifi {
		t.Fatalf("favourites: %q %v", prefs.String("favourites"), err)
	}

	// A PATCH of what was read changes the title and never the pin.
	resp, out = e.do("PATCH", "/api/v1/notes/"+wifi, map[string]any{"title": "Wi-Fi at home", "pinned": false})
	e.mustStatus(resp, 200, out)
	if out["pinned"] != true || out["title"] != "Wi-Fi at home" {
		t.Fatalf("patched: %v", out)
	}

	resp, out = e.do("DELETE", "/api/v1/notes/"+trip+"/pin", nil)
	e.mustStatus(resp, 200, out)
	resp, out = e.do("GET", "/api/v1/notes", nil)
	e.mustStatus(resp, 200, out)
	for _, it := range out["notes"].([]any) {
		n := it.(map[string]any)
		if n["pinned"] != (n["id"] == wifi) {
			t.Fatalf("list: %v", n)
		}
	}

	for _, id := range []string{"nowhere", trip} {
		if id == trip {
			resp, _ = e.do("DELETE", "/api/v1/notes/"+trip, nil)
			if resp.StatusCode >= 300 {
				t.Fatalf("delete: %d", resp.StatusCode)
			}
		}
		if resp, out = e.do("PUT", "/api/v1/notes/"+id+"/pin", nil); resp.StatusCode != 404 {
			t.Fatalf("%s: %d %v", id, resp.StatusCode, out)
		}
	}
	anon := e.bearerClient()
	for _, scope := range []string{"read", "agent"} {
		resp, out = anon.do("PUT", "/api/v1/notes/"+wifi+"/pin", nil, bearer(e.token(scope))...)
		if resp.StatusCode != 403 || errCode(out) != "insufficient_scope" {
			t.Fatalf("%s token: %d %v", scope, resp.StatusCode, out)
		}
	}
	// A token limited to workspaces reads the pin of the notes it reaches and changes none.
	resp, out = e.do("POST", "/api/v1/workspaces", map[string]any{"name": "Work"})
	e.mustStatus(resp, 201, out)
	resp, out = e.do("POST", "/api/v1/tokens", map[string]any{"name": "Work only", "scope": "full", "workspaces": []string{out["id"].(string)}})
	e.mustStatus(resp, 201, out)
	limited := out["secret"].(string)
	resp, out = anon.do("GET", "/api/v1/notes", nil, bearer(limited)...)
	e.mustStatus(resp, 200, out)
	if n := len(out["notes"].([]any)); n != 0 {
		t.Fatalf("a limited token lists %d notes", n)
	}
	resp, out = anon.do("PUT", "/api/v1/notes/"+wifi+"/pin", nil, bearer(limited)...)
	if resp.StatusCode != 403 || errCode(out) != "token_restricted" {
		t.Fatalf("limited token: %d %v", resp.StatusCode, out)
	}
	if resp, _ = anon.do("PUT", "/api/v1/notes/"+wifi+"/pin", nil); resp.StatusCode != 401 {
		t.Fatalf("signed out: %d", resp.StatusCode)
	}
}
