package httpapi

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

const guestICS = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:visit\r\nDTSTART:20261020T100000Z\r\nDTEND:20261020T110000Z\r\nSUMMARY:Site visit\r\n" +
	"ORGANIZER;CN=Ines:mailto:ines@example.org\r\nATTENDEE;CN=M. Bianchi:mailto:Marco@example.org\r\nATTENDEE;CUTYPE=ROOM;CN=Room 4:mailto:room@example.org\r\nEND:VEVENT\r\n" +
	"BEGIN:VEVENT\r\nUID:lunch\r\nDTSTART:20261021T120000Z\r\nDTEND:20261021T130000Z\r\nSUMMARY:Lunch with Yusuf\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n"

func (e *env) peopleSwitch(v string, ts int) {
	e.t.Helper()
	resp, out := e.do("POST", "/api/v1/sync", map[string]any{"device": "d1", "ops": []map[string]any{
		{"id": fmt.Sprint("pp", ts), "entity": "user_prefs", "entityId": "me", "field": "people", "value": v, "ts": ts, "device": "d1"}}})
	e.mustStatus(resp, 200, out)
}

// guestsOf is the guests of the event called title, "none" without the field.
func (e *env) guestsOf(title string, headers ...string) string {
	e.t.Helper()
	resp, out := e.do("GET", eventsPath, nil, headers...)
	e.mustStatus(resp, 200, out)
	for _, x := range out["events"].([]any) {
		if ev := x.(map[string]any); ev["summary"] == title {
			list, ok := ev["guests"].([]any)
			if !ok {
				return "none"
			}
			names := []string{}
			for _, g := range list {
				names = append(names, fmt.Sprint(g.(map[string]any)["name"], " ", g.(map[string]any)["email"]))
			}
			return strings.Join(names, ", ")
		}
	}
	e.t.Fatalf("no event %q in %v", title, out)
	return ""
}

// people-in-meetings D2: guests are for the person whose calendar it is, with
// People on, from a session or a full token.
func TestEventGuests(t *testing.T) {
	sc := newSharedCalendar(t)
	src := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, guestICS) }))
	defer src.Close()
	add := func() string {
		return sc.alice.expect("POST", subsPath, map[string]any{"url": src.URL, "name": "Visits", "workspaceId": sc.family}, 201, "")["subscription"].(map[string]any)["id"].(string)
	}
	id := add()
	if got := sc.alice.guestsOf("Site visit"); got != "none" {
		t.Fatalf("People off = %s", got)
	}
	sc.alice.peopleSwitch("on", 100)
	sc.bob.peopleSwitch("on", 100)
	sc.alice.expect("POST", subsPath+"/"+id+"/refresh", nil, 200, "")
	const want = "Ines ines@example.org, M. Bianchi marco@example.org"
	if got := sc.alice.guestsOf("Site visit"); got != want {
		t.Fatalf("guests = %s", got)
	}
	if got := sc.alice.guestsOf("Lunch with Yusuf"); got != "none" {
		t.Fatalf("nobody invited = %s", got)
	}
	c := sc.alice.bearerClient()
	if got := c.guestsOf("Site visit", bearer(sc.alice.token("full"))...); got != want {
		t.Fatalf("full token = %s", got)
	}
	for _, scope := range []string{"read", "agent"} {
		if got := c.guestsOf("Site visit", bearer(sc.alice.token(scope))...); got != "none" {
			t.Errorf("%s token = %s", scope, got)
		}
	}
	limited := sc.alice.expect("POST", "/api/v1/tokens", map[string]any{"name": "Home", "scope": "full", "workspaces": []string{sc.family}}, 201, "")["secret"].(string)
	if got := c.guestsOf("Site visit", bearer(limited)...); got != "none" {
		t.Errorf("limited token = %s", got)
	}
	if got := sc.bob.guestsOf("Site visit"); got != "none" {
		t.Errorf("a member it is shared with = %s", got)
	}
	if resp, out := c.do("GET", eventsPath, nil); resp.StatusCode != 401 {
		t.Errorf("signed out = %d %v", resp.StatusCode, out)
	}
	sc.alice.peopleSwitch("off", 200)
	if got := sc.alice.guestsOf("Site visit"); got != "none" {
		t.Fatalf("switched off = %s", got)
	}
}

// people-in-meetings D5: an app is told the saved people it may see, never the guests.
func TestEventPeopleOverMCP(t *testing.T) {
	e, _, secret, _ := agentReady(t)
	feedsOn(t, e)
	calendarDay(e)
	yes := true
	if err := e.hooks.SeedAllowPrivate(t.Context(), &yes); err != nil {
		t.Fatal(err)
	}
	e.peopleSwitch("on", 100)
	src := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, guestICS) }))
	defer src.Close()
	resp, out := e.do("POST", subsPath, map[string]any{"url": src.URL, "name": "Visits"})
	e.mustStatus(resp, 201, out)
	person := func(body map[string]any) string {
		resp, out := e.do("POST", "/api/v1/people", body)
		e.mustStatus(resp, 201, out)
		return out["id"].(string)
	}
	marco := person(map[string]any{"name": "Marco Bianchi", "ways": []map[string]string{{"kind": "email", "label": "", "value": "marco@example.org"}}})
	person(map[string]any{"name": "Yusuf", "private": true})
	events := func() string {
		return fmt.Sprint(e.mustTool(secret, "list_calendar_events", map[string]any{"from": "2026-10-19", "to": "2026-10-26"}))
	}
	if got := events(); strings.Contains(got, "people:") {
		t.Fatalf("not allowed, yet: %s", got)
	}
	resp, out = e.do("PUT", "/api/v1/me/agent-access", map[string]any{"allow_people": true})
	e.mustStatus(resp, 200, out)
	got := events()
	if strings.Count(got, "people:") != 1 || !strings.Contains(got, marco) || !strings.Contains(got, "Marco Bianchi") {
		t.Fatalf("allowed: %s", got)
	}
	for _, hidden := range []string{"example.org", "Ines", "guests"} {
		if strings.Contains(got, hidden) {
			t.Errorf("%s is in the answer: %s", hidden, got)
		}
	}
}
