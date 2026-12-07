package httpapi

import (
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/calsync/calsynctest"
)

// PATCH calendar_colors chooses a calendar's colour (GitHub issue #2180): the
// view shows it, "" forgets it, a bad colour or another calendar is refused,
// and a request without credentials is refused.
func TestCalendarConnectionColors(t *testing.T) {
	e, _ := calsyncEnv(t)
	calsyncOn(t, e)
	cal := calsynctest.New()
	t.Cleanup(cal.Close)
	cal.AddCalendar("home", &calsynctest.Calendar{Name: "Home"})
	allowPrivateTargets(t, e)
	resp, out := e.do("POST", "/api/v1/calendar-sync/connections", map[string]any{"server_url": cal.URL, "username": "me", "password": "app-pass"})
	e.mustStatus(resp, 201, out)
	c := connOf(out)
	id := c["id"].(string)
	var home string
	for _, x := range c["calendars"].([]any) {
		if m := x.(map[string]any); m["name"] == "Home" {
			home = m["url"].(string)
		}
	}
	resp, out = e.do("PATCH", "/api/v1/calendar-sync/connections/"+id, map[string]any{"calendar_colors": map[string]string{home: "#3b82f6"}})
	e.mustStatus(resp, 200, out)
	if got := connOf(out)["calendar_colors"].(map[string]any); got[home] != "#3b82f6" {
		t.Fatalf("colours = %v", got)
	}
	for _, bad := range []map[string]string{{home: "blue"}, {"https://elsewhere.example/cal/": "#3b82f6"}} {
		resp, out = e.do("PATCH", "/api/v1/calendar-sync/connections/"+id, map[string]any{"calendar_colors": bad})
		if resp.StatusCode != 400 {
			t.Fatalf("%v = %d %v", bad, resp.StatusCode, out)
		}
	}
	anon := newClientFor(e)
	resp, out = anon.do("PATCH", "/api/v1/calendar-sync/connections/"+id, map[string]any{"calendar_colors": map[string]string{home: "#ef4444"}})
	e.mustStatus(resp, 401, out)
	resp, out = e.do("PATCH", "/api/v1/calendar-sync/connections/"+id, map[string]any{"calendar_colors": map[string]string{home: ""}})
	e.mustStatus(resp, 200, out)
	if got := connOf(out)["calendar_colors"].(map[string]any); len(got) != 0 {
		t.Fatalf("after forgetting = %v", got)
	}
}
