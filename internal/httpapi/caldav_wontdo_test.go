package httpapi

import (
	"strings"
	"testing"
)

// OpenSpec change wont-do, design D6: STATUS:CANCELLED closes a task as won't
// do, COMPLETED makes it done, an open status reopens it; a won't-do task is
// served as CANCELLED; on a series CANCELLED skips the current occurrence.
func TestCaldavCancelledIsWontDo(t *testing.T) {
	e, c := davSetup(t)
	c.must("PUT", c.cal("inbox")+"t1.ics", vtodoBody("t1", "SUMMARY:Repaint the fence"), 201)
	c.must("PUT", c.cal("inbox")+"t1.ics", vtodoBody("t1", "SUMMARY:Repaint the fence", "STATUS:CANCELLED"), 204)
	if task := e.task("t1"); task["completed_at"] == nil || task["skipped"] != true {
		t.Fatalf("not won't do: %v", task)
	}
	if _, ics := c.must("GET", c.cal("inbox")+"t1.ics", "", 200); !strings.Contains(ics, "STATUS:CANCELLED") {
		t.Fatalf("not served as cancelled: %s", ics)
	}
	c.must("PUT", c.cal("inbox")+"t1.ics", vtodoBody("t1", "SUMMARY:Repaint the fence", "STATUS:COMPLETED"), 204)
	if task := e.task("t1"); task["completed_at"] == nil || task["skipped"] != false {
		t.Fatalf("not done: %v", task)
	}
	c.must("PUT", c.cal("inbox")+"t1.ics", vtodoBody("t1", "SUMMARY:Repaint the fence", "STATUS:CANCELLED"), 204)
	c.must("PUT", c.cal("inbox")+"t1.ics", vtodoBody("t1", "SUMMARY:Repaint the fence", "STATUS:NEEDS-ACTION"), 204)
	if task := e.task("t1"); task["completed_at"] != nil || task["skipped"] != false {
		t.Fatalf("not reopened: %v", task)
	}
	// A new task sent cancelled is created closed as won't do.
	c.must("PUT", c.cal("inbox")+"t2.ics", vtodoBody("t2", "SUMMARY:Old idea", "STATUS:CANCELLED"), 201)
	if task := e.task("t2"); task["completed_at"] == nil || task["skipped"] != true {
		t.Fatalf("new task not won't do: %v", task)
	}
	// A series sent cancelled skips its occurrence and stays open.
	c.must("PUT", c.cal("inbox")+"r1.ics", vtodoBody("r1", "SUMMARY:Bins", "DUE;VALUE=DATE:20261012", "RRULE:FREQ=WEEKLY"), 201)
	_, ics := c.must("GET", c.cal("inbox")+"r1.ics", "", 200)
	c.must("PUT", c.cal("inbox")+"r1.ics", strings.Replace(ics, "STATUS:NEEDS-ACTION", "STATUS:CANCELLED", 1), 204)
	task := e.task("r1")
	if task["completed_at"] != nil || task["skipped"] == true || task["due"].(map[string]any)["date"] == "2026-10-12" {
		t.Fatalf("series not skipped on: %v", task)
	}
	if rec := e.task(occurrenceID("r1", "2026-10-12")); rec == nil || rec["skipped"] != true || rec["completed_at"] == nil {
		t.Fatalf("occurrence not recorded as skipped: %v", rec)
	}
}
