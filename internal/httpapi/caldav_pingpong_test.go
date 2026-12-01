package httpapi

import (
	"fmt"
	"regexp"
	"slices"
	"strings"
	"testing"
)

// Issue #1941 (OpenSpec change caldav-idempotent-put): two calendar apps on one
// account, each fetching a changed task and writing it back in its own
// serialisation, must not keep changing it. Every write the server turned
// into ops moved the ETag and the CTag, so the other app fetched and wrote it
// back again, and the web app synced about once a second.

var ctagRe = regexp.MustCompile(`<cs:getctag>([^<]*)</cs:getctag>`)

func (c *davClient) ctag(cal string) string {
	c.e.t.Helper()
	_, out := c.must("PROPFIND", c.cal(cal), propfindCalendars, 207, "Depth", "0")
	m := ctagRe.FindStringSubmatch(out)
	if m == nil {
		c.e.t.Fatalf("no ctag:\n%s", out)
	}
	return m[1]
}

func icsLines(s string) []string {
	var out []string
	for l := range strings.SplitSeq(strings.ReplaceAll(s, "\r\n ", ""), "\r\n") {
		if l != "" {
			out = append(out, l)
		}
	}
	return out
}

// reserialise re-orders the VTODO's own properties and each VALARM's with
// order, stamps it as a client does, adds the client's properties and renews
// or drops the alarm UIDs: what an app that rebuilds the VTODO from its own
// model sends back for a task it did not change.
func reserialise(ics string, order func([]string), stamp string, alarmUID func(string) string, add ...string) string {
	ls := icsLines(ics)
	var out []string
	var todo, alarm []string
	depth := 0
	for _, l := range ls {
		switch {
		case l == "BEGIN:VTODO":
			out = append(out, l)
			depth = 1
		case l == "BEGIN:VALARM":
			alarm = []string{}
			depth = 2
		case l == "END:VALARM":
			order(alarm)
			todo = append(todo, "BEGIN:VALARM")
			todo = append(todo, alarm...)
			todo = append(todo, "END:VALARM")
			depth = 1
		case l == "END:VTODO":
			todo = slices.DeleteFunc(todo, func(l string) bool {
				return strings.HasPrefix(l, "DTSTAMP:") || strings.HasPrefix(l, "LAST-MODIFIED:") || strings.HasPrefix(l, "SEQUENCE:")
			})
			// Keep each VALARM block whole; order the properties around them.
			var plain, blocks []string
			in := false
			for _, p := range todo {
				if p == "BEGIN:VALARM" {
					in = true
				}
				if in {
					blocks = append(blocks, p)
				} else {
					plain = append(plain, p)
				}
				if p == "END:VALARM" {
					in = false
				}
			}
			for _, a := range add {
				if name, _, _ := strings.Cut(a, ":"); !slices.ContainsFunc(plain, func(p string) bool { return strings.HasPrefix(p, name+":") }) {
					plain = append(plain, a)
				}
			}
			plain = append(plain, "DTSTAMP:"+stamp, "LAST-MODIFIED:"+stamp, "SEQUENCE:"+stamp[len(stamp)-2:len(stamp)-1])
			order(plain)
			out = append(out, plain...)
			out = append(out, blocks...)
			out = append(out, l)
			depth = 0
		case depth == 2:
			if name, val, ok := strings.Cut(l, ":"); ok && (name == "UID" || name == "X-WR-ALARMUID") {
				if u := alarmUID(val); u != "" {
					alarm = append(alarm, name+":"+u)
				}
				continue
			}
			alarm = append(alarm, l)
		case depth == 1:
			todo = append(todo, l)
		default:
			out = append(out, l)
		}
	}
	return strings.Join(out, "\r\n") + "\r\n"
}

func opCount(e *env) int {
	e.t.Helper()
	var n int
	if err := e.db.QueryRow(`SELECT COUNT(*) FROM ops`).Scan(&n); err != nil {
		e.t.Fatal(err)
	}
	return n
}

func TestCaldavClientsDoNotPingPong(t *testing.T) {
	e, apple := davSetup(t)
	planify := newDavClient(e, "owner@example.com", apple.uid)
	resp, out := e.do("POST", "/api/v1/tasks", map[string]any{
		"title": "Water, the tomatoes", "description": "Rain barrel; two cans", "priority": 2,
		"due": map[string]any{"date": "2027-03-02", "time": "09:30", "tz": "Europe/Berlin"},
	})
	e.mustStatus(resp, 201, out)
	id := out["id"].(string)
	for _, r := range []map[string]any{
		{"task_id": id, "kind": "relative", "offset_minutes": -15},
		{"task_id": id, "fire_at": int64(1803452400000)},
	} {
		resp, out = e.do("POST", "/api/v1/reminders", r)
		e.mustStatus(resp, 201, out)
	}
	path := apple.cal("inbox") + id + ".ics"
	// Apple Reminders: its own property order (reversed here), its sort order
	// and fresh alarm UIDs of its own on every save.
	n := 0
	appleSave := func(ics string) string {
		n++
		return reserialise(ics, slices.Reverse[[]string], fmt.Sprintf("20270101T0000%02dZ", n),
			func(u string) string { return u + "-apple" }, "X-APPLE-SORT-ORDER:731", "X-APPLE-UNIVERSALID:abc")
	}
	// Planify: sorted properties, a property of its own, no alarm UIDs.
	planifySave := func(ics string) string {
		n++
		return reserialise(ics, slices.Sort[[]string], fmt.Sprintf("20270102T0000%02dZ", n),
			func(string) string { return "" }, "X-PLANIFY-PINNED:FALSE")
	}
	// Each app first adds its own properties: real client data, written once.
	for _, c := range []struct {
		dav  *davClient
		save func(string) string
	}{{apple, appleSave}, {planify, planifySave}} {
		_, ics := c.dav.must("GET", path, "", 200)
		c.dav.must("PUT", path, c.save(ics), 204)
	}
	ops, ctag := opCount(e), apple.ctag("inbox")
	etag, _ := apple.must("GET", path, "", 200)
	// Then they bounce the task between them: nothing may be written.
	for range 5 {
		for _, c := range []struct {
			dav  *davClient
			save func(string) string
		}{{apple, appleSave}, {planify, planifySave}} {
			_, ics := c.dav.must("GET", path, "", 200)
			c.dav.must("PUT", path, c.save(ics), 204)
		}
	}
	if got := opCount(e) - ops; got != 0 {
		t.Errorf("10 unchanged writes wrote %d ops", got)
	}
	if got := apple.ctag("inbox"); got != ctag {
		t.Errorf("CTag moved: %s -> %s", ctag, got)
	}
	if resp, _ := apple.must("GET", path, "", 200); resp.Header.Get("ETag") != etag.Header.Get("ETag") {
		t.Errorf("ETag moved")
	}
	if rs := e.reminders(id); len(rs) != 2 {
		t.Fatalf("reminders: %v", rs)
	}
	_, ics := apple.must("GET", path, "", 200)
	for _, want := range []string{"X-APPLE-SORT-ORDER:731", "X-APPLE-UNIVERSALID:abc", "X-PLANIFY-PINNED:FALSE", "TRIGGER;RELATED=END:-PT15M"} {
		if !strings.Contains(ics, want) {
			t.Errorf("served VTODO lost %q:\n%s", want, ics)
		}
	}
}

// A real change still writes: an alarm without a UID whose trigger changed
// replaces the reminder, and changed client data is stored.
func TestCaldavReserialisedChangesStillWrite(t *testing.T) {
	e, c := davSetup(t)
	c.must("PUT", c.cal("inbox")+"t1.ics", vtodoBody("t1", "SUMMARY:A", "DUE;VALUE=DATE:20270302",
		"X-A:1", "X-B:2", "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT15M", "END:VALARM"), 201)
	first := e.reminders("t1")
	if len(first) != 1 {
		t.Fatalf("reminders: %v", first)
	}
	// Same alarm without its UID, client data in another order: nothing.
	before := opCount(e)
	c.must("PUT", c.cal("inbox")+"t1.ics", vtodoBody("t1", "SUMMARY:A", "DUE;VALUE=DATE:20270302",
		"BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "END:VALARM", "X-B:2", "X-A:1"), 204)
	if got := opCount(e) - before; got != 0 {
		t.Fatalf("unchanged PUT wrote %d ops", got)
	}
	// The trigger changed: a new reminder replaces the old one.
	c.must("PUT", c.cal("inbox")+"t1.ics", vtodoBody("t1", "SUMMARY:A", "DUE;VALUE=DATE:20270302",
		"X-A:1", "X-B:2", "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT30M", "END:VALARM"), 204)
	rs := e.reminders("t1")
	if len(rs) != 1 || rs[0]["offset_minutes"] != float64(-30) || rs[0]["id"] == first[0]["id"] {
		t.Fatalf("changed alarm: %v", rs)
	}
	// Changed client data is stored.
	c.must("PUT", c.cal("inbox")+"t1.ics", vtodoBody("t1", "SUMMARY:A", "DUE;VALUE=DATE:20270302",
		"X-A:1", "X-B:3", "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT30M", "END:VALARM"), 204)
	if _, ics := c.must("GET", c.cal("inbox")+"t1.ics", "", 200); !strings.Contains(ics, "X-B:3") {
		t.Fatalf("client data not stored:\n%s", ics)
	}
}
