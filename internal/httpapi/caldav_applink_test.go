package httpapi

import (
	"strings"
	"testing"
)

// TestCaldavURLAppLinkOrigin (app-links D5, "CalDAV URL as origin"): a VTODO URL
// that is a link into another app or a web address (caldav-web-url) becomes the
// origin of a task without one, a later URL updates an origin CalDAV set, and a
// task with an origin of its own keeps it. The URL line stays client data.
func TestCaldavURLAppLinkOrigin(t *testing.T) {
	e, c := davSetup(t)
	link := "obsidian://open?vault=V&file=Note"
	c.must("PUT", c.cal("inbox")+"note-task.ics", vtodoBody("note-task", "SUMMARY:From the note", "URL:"+link), 201, "If-None-Match", "*")
	o, _ := e.task("note-task")["origin"].(map[string]any)
	if o["kind"] != "url" || o["url"] != link || o["provider"] != "caldav" {
		t.Fatalf("origin = %v", e.task("note-task")["origin"])
	}
	_, ics := c.must("GET", c.cal("inbox")+"note-task.ics", "", 200)
	if !strings.Contains(ics, "URL:"+link) {
		t.Fatalf("the URL line is not served back:\n%s", ics)
	}

	moved := "obsidian://open?vault=V&file=Other"
	c.must("PUT", c.cal("inbox")+"note-task.ics", vtodoBody("note-task", "SUMMARY:From the note", "URL:"+moved), 204)
	if o, _ := e.task("note-task")["origin"].(map[string]any); o["url"] != moved {
		t.Fatalf("a later URL did not update the origin: %v", o)
	}

	// An http(s) URL becomes the origin too (caldav-web-url, #3306), and is served back as it came.
	c.must("PUT", c.cal("inbox")+"web.ics", vtodoBody("web", "SUMMARY:Page", "URL:http://www.web.de/test"), 201, "If-None-Match", "*")
	if o, _ := e.task("web")["origin"].(map[string]any); o["kind"] != "url" || o["url"] != "http://www.web.de/test" || o["provider"] != "caldav" {
		t.Fatalf("http URL did not become the origin: %v", e.task("web")["origin"])
	}
	if _, ics := c.must("GET", c.cal("inbox")+"web.ics", "", 200); !strings.Contains(ics, "URL:http://www.web.de/test") {
		t.Fatalf("the http URL line is not served back:\n%s", ics)
	}

	// An origin the task already has from elsewhere is never replaced.
	resp, out := e.do("PATCH", "/api/v1/tasks/web", map[string]any{"origin": map[string]any{"kind": "url", "url": "https://example.com/x"}})
	e.mustStatus(resp, 200, out)
	c.must("PUT", c.cal("inbox")+"web.ics", vtodoBody("web", "SUMMARY:Page", "URL:zotero://select/items/ABC"), 204)
	if o, _ := e.task("web")["origin"].(map[string]any); o["url"] != "https://example.com/x" {
		t.Fatalf("an origin of its own was replaced: %v", o)
	}

	// A denied scheme is never an origin.
	c.must("PUT", c.cal("inbox")+"js.ics", vtodoBody("js", "SUMMARY:x", "URL:javascript:alert(1)"), 201, "If-None-Match", "*")
	if o := e.task("js")["origin"]; o != nil {
		t.Fatalf("javascript URL became an origin: %v", o)
	}
}
