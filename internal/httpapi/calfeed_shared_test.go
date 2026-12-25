package httpapi

import (
	"context"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

// Calendars shared with a workspace (OpenSpec change workspace-calendars).

const (
	subsPath   = "/api/v1/calendar-feeds/subscriptions"
	eventsPath = "/api/v1/calendar-feeds/events?from=2026-10-19&to=2026-10-26"
)

type sharedCalendar struct {
	*shareEnv
	family, other, id, url string
}

// newSharedCalendar has Alice's School shared with Family, where Bob is too,
// her Private shared with nobody, and a workspace only she is in.
func newSharedCalendar(t *testing.T) *sharedCalendar {
	se := newShareEnv(t)
	feedsOn(t, se.alice)
	calendarDay(se.alice)
	yes := true
	if err := se.alice.hooks.SeedAllowPrivate(context.Background(), &yes); err != nil {
		t.Fatal(err)
	}
	src := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, icsBody) }))
	t.Cleanup(src.Close)
	sc := &sharedCalendar{shareEnv: se, url: src.URL + "/secret-path.ics"}
	sc.family = se.alice.expect("POST", "/api/v1/workspaces", map[string]any{"name": "Family"}, 201, "")["id"].(string)
	sc.other = se.alice.expect("POST", "/api/v1/workspaces", map[string]any{"name": "Work"}, 201, "")["id"].(string)
	addByEmail(se.alice, se.bob, "/api/v1/workspaces/"+sc.family+"/members", "bob@example.com", "member")
	se.alice.expect("POST", subsPath, map[string]any{"url": sc.url, "name": "Private"}, 201, "")
	sub := se.alice.expect("POST", subsPath, map[string]any{"url": sc.url, "name": "School", "workspaceId": sc.family}, 201, "")["subscription"].(map[string]any)
	sc.id = sub["id"].(string)
	if sub["workspaceId"] != sc.family || sub["mine"] != true || sub["url"] != sc.url {
		t.Fatalf("created = %v", sub)
	}
	return sc
}

// subscriptionNames lists the calendars in a response, in order.
func subscriptionNames(out map[string]any) string {
	var names []string
	for _, s := range out["subscriptions"].([]any) {
		names = append(names, s.(map[string]any)["name"].(string))
	}
	return strings.Join(names, ",")
}

func (sc *sharedCalendar) reads(e *env, want string, events int, headers ...string) map[string]any {
	e.t.Helper()
	resp, list := e.do("GET", subsPath, nil, headers...)
	e.mustStatus(resp, 200, list)
	if got := subscriptionNames(list); got != want {
		e.t.Fatalf("subscriptions = %q, want %q", got, want)
	}
	resp, out := e.do("GET", eventsPath, nil, headers...)
	e.mustStatus(resp, 200, out)
	if got := subscriptionNames(out); got != want || len(out["events"].([]any)) != events {
		e.t.Fatalf("events = %q %d, want %q %d", got, len(out["events"].([]any)), want, events)
	}
	return list
}

func TestSharedCalendarIsReadByTheWorkspace(t *testing.T) {
	sc := newSharedCalendar(t)
	carol := sc.carol
	sc.reads(sc.alice, "Private,School", 4)
	sc.reads(carol, "", 0)
	school := sc.reads(sc.bob, "School", 2)["subscriptions"].([]any)[0].(map[string]any)
	if school["url"] != "" || school["mine"] != false || school["workspaceId"] != sc.family {
		t.Fatalf("Bob's view = %v", school)
	}
	// Bob reads it and nothing more; a stranger finds nothing.
	for _, c := range []struct{ method, path string }{{"PATCH", subsPath + "/" + sc.id}, {"DELETE", subsPath + "/" + sc.id}, {"POST", subsPath + "/" + sc.id + "/refresh"}} {
		sc.bob.expect(c.method, c.path, map[string]any{"name": "x"}, 403, "forbidden")
		carol.expect(c.method, c.path, map[string]any{"name": "x"}, 404, "not_found")
	}
	anon := newClientAt(sc.alice, "10.9.9.41")
	anon.expect("PATCH", subsPath+"/"+sc.id, map[string]any{"workspaceId": sc.family}, 401, "unauthorized")
	sc.reads(sc.alice, "Private,School", 4)
	// It does not count toward Bob's limit.
	for i := range 10 {
		if _, err := sc.alice.db.Exec(`INSERT INTO calendar_subscriptions(id,user_id,url,interval_seconds,next_fetch_at,created_at,updated_at)
			SELECT ?, id, 'https://cal.example/x.ics', 3600, 0, 1, 1 FROM users WHERE email = 'bob@example.com'`, fmt.Sprintf("b%d", i)); err != nil {
			t.Fatal(err)
		}
		if i == 8 {
			sc.bob.expect("POST", subsPath, map[string]any{"url": sc.url}, 201, "")
			break
		}
	}
	sc.bob.expect("POST", subsPath, map[string]any{"url": sc.url}, 400, "limit_reached")
}

func TestSharedCalendarStopsBeingShared(t *testing.T) {
	sc := newSharedCalendar(t)
	path := subsPath + "/" + sc.id
	// A workspace she is not in, or that does not exist: nothing changes.
	theirs := sc.bob.expect("POST", "/api/v1/workspaces", map[string]any{"name": "Bob's"}, 201, "")["id"].(string)
	for _, ws := range []string{theirs, "nope"} {
		sc.alice.expect("PATCH", path, map[string]any{"workspaceId": ws, "name": "Renamed"}, 404, "not_found")
		sc.alice.expect("POST", subsPath, map[string]any{"url": sc.url, "workspaceId": ws}, 404, "not_found")
	}
	sc.reads(sc.bob, "School", 2)
	// Another change leaves the sharing alone; null ends it, and it can come back.
	sc.alice.expect("PATCH", path, map[string]any{"name": "Our school"}, 200, "")
	sc.reads(sc.bob, "Our school", 2)
	sc.alice.expect("PATCH", path, map[string]any{"workspaceId": nil}, 200, "")
	sc.reads(sc.bob, "", 0)
	sc.alice.expect("PATCH", path, map[string]any{"workspaceId": sc.family}, 200, "")
	sc.reads(sc.bob, "Our school", 2)
	// Alice leaves: it stays hers and nobody else's.
	members := "/api/v1/workspaces/" + sc.family
	var alice, bob string
	_ = sc.alice.db.QueryRow(`SELECT id FROM users WHERE email='alice@example.com'`).Scan(&alice)
	_ = sc.alice.db.QueryRow(`SELECT id FROM users WHERE email='bob@example.com'`).Scan(&bob)
	if _, err := sc.alice.db.Exec(`DELETE FROM workspace_members WHERE workspace_id = ? AND user_id = ?`, sc.family, alice); err != nil {
		t.Fatal(err)
	}
	sc.reads(sc.bob, "", 0)
	sc.reads(sc.alice, "Private,Our school", 4)
	if _, err := sc.alice.db.Exec(`INSERT INTO workspace_members(workspace_id,user_id,role,created_at) VALUES(?,?,'owner',1)`, sc.family, alice); err != nil {
		t.Fatal(err)
	}
	sc.reads(sc.bob, "Our school", 2)
	// Bob is removed; then the workspace is deleted.
	resp, out := sc.alice.do("DELETE", members+"/members/"+bob, nil)
	if resp.StatusCode/100 != 2 {
		t.Fatalf("remove = %d %v", resp.StatusCode, out)
	}
	sc.reads(sc.bob, "", 0)
	resp, out = sc.alice.do("DELETE", members, nil)
	if resp.StatusCode/100 != 2 {
		t.Fatalf("delete = %d %v", resp.StatusCode, out)
	}
	sc.reads(sc.alice, "Private,Our school", 4)
}

func TestSharedCalendarAndLimitedTokens(t *testing.T) {
	sc := newSharedCalendar(t)
	limited := func(e *env, scope string, ws ...string) []string {
		return bearer(e.expect("POST", "/api/v1/tokens", map[string]any{"name": "Home app", "scope": scope, "workspaces": ws}, 201, "")["secret"].(string))
	}
	hers, his, work := limited(sc.alice, "full", sc.family), limited(sc.bob, "read", sc.family), limited(sc.alice, "full", sc.other)
	c := sc.alice.bearerClient()
	// Alice's own Private is not in reach either.
	sc.reads(c, "School", 2, hers...)
	sc.reads(c, "School", 2, his...)
	sc.reads(c, "", 0, work...)
	var private string
	_ = sc.alice.db.QueryRow(`SELECT id FROM calendar_subscriptions WHERE name='Private'`).Scan(&private)
	expect := func(method, path string, body any, status int, code string, h []string) map[string]any {
		t.Helper()
		resp, out := c.do(method, path, body, h...)
		if resp.StatusCode != status || (code != "" && errCode(out) != code) {
			t.Fatalf("%s %s = %d %v, want %d %s", method, path, resp.StatusCode, out, status, code)
		}
		return out
	}
	expect("PATCH", subsPath+"/"+private, map[string]any{"workspaceId": sc.family}, 404, "not_found", hers)
	expect("PATCH", subsPath+"/"+sc.id, map[string]any{"name": "x"}, 404, "not_found", work)
	expect("POST", subsPath, map[string]any{"url": sc.url}, 403, "token_restricted", hers)
	expect("POST", subsPath, map[string]any{"url": sc.url, "workspaceId": sc.other}, 403, "token_restricted", hers)
	expect("PATCH", subsPath+"/"+sc.id, map[string]any{"workspaceId": nil}, 403, "token_restricted", hers)
	expect("PATCH", subsPath+"/"+sc.id, map[string]any{"workspaceId": sc.other}, 403, "token_restricted", hers)
	expect("POST", subsPath, map[string]any{"url": sc.url, "workspaceId": sc.family}, 403, "insufficient_scope", his)
	for _, p := range []string{"/api/v1/calendar-feeds/feed", "/api/v1/settings/calendar-feeds"} {
		expect("GET", p, nil, 403, "token_restricted", hers)
	}
	football := expect("POST", subsPath, map[string]any{"url": sc.url, "name": "Football", "workspaceId": sc.family}, 201, "", hers)["subscription"].(map[string]any)
	sc.reads(sc.bob, "School,Football", 4)
	expect("DELETE", subsPath+"/"+football["id"].(string), nil, 204, "", hers)
	sc.reads(sc.bob, "School", 2)
}

func TestSharedCalendarWakesMembers(t *testing.T) {
	sc := newSharedCalendar(t)
	st := sc.bob.connected("laptop")
	for _, body := range []map[string]any{{"workspaceId": nil}, {"workspaceId": sc.family}, {"color": "#ef4444"}} {
		sc.alice.expect("PATCH", subsPath+"/"+sc.id, body, 200, "")
		if _, ok := st.next(t, "calendar", 2*time.Second); !ok {
			t.Fatalf("Bob was not told of %v", body)
		}
	}
	sc.alice.expect("DELETE", subsPath+"/"+sc.id, nil, 204, "")
	if _, ok := st.next(t, "calendar", 2*time.Second); !ok {
		t.Fatal("Bob was not told of the deletion")
	}
}
