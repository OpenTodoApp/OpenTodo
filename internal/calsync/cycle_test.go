package calsync

import (
	"context"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/calsync/calsynctest"
)

// Both kinds of server: with sync-collection and with ETag listings only.
func forBothServers(t *testing.T, f func(t *testing.T, h *harness)) {
	for _, mode := range []string{"sync-token", "etag-listing"} {
		t.Run(mode, func(t *testing.T) {
			h := newHarness(t)
			h.srv.NoSyncToken = mode == "etag-listing"
			f(t, h)
		})
	}
}

func TestDiscovery(t *testing.T) {
	h := newHarness(t)
	h.srv.AddCalendar("tasks", &calsynctest.Calendar{Name: "Reminders", Comps: []string{"VTODO"}})
	h.srv.AddCalendar("holidays", &calsynctest.Calendar{Name: "Holidays", ReadOnly: true, TimeZone: "Europe/Berlin"})
	// A host without a path goes through /.well-known/caldav and its redirect.
	host := strings.TrimPrefix(h.srv.URL, "http://")
	base, d, err := h.w.DiscoverCalDAV(h.ctx, "http://"+host, "me", "app-pass")
	if err != nil {
		t.Fatal(err)
	}
	if base != h.srv.URL || d.Home != h.srv.Home() || !strings.HasSuffix(d.Principal, "/dav/principals/me/") {
		t.Fatalf("discovery = %q %+v", base, d)
	}
	if len(d.Calendars) != 2 {
		t.Fatalf("calendars = %+v (the VTODO-only one must be left out)", d.Calendars)
	}
	hol, work := d.Calendars[0], d.Calendars[1]
	if hol.Name != "Holidays" || !hol.ReadOnly || hol.TimeZone != "Europe/Berlin" || work.Name != "Work" || work.ReadOnly || work.Color != "#3366CC" {
		t.Fatalf("calendars = %+v", d.Calendars)
	}
	if _, _, err := h.w.DiscoverCalDAV(h.ctx, h.srv.URL, "me", "wrong"); reasonOf(err) != ReasonUnauthorized {
		t.Fatalf("wrong password = %v", err)
	}
	if got, _ := StartURL("me@fastmail.com"); got != "https://fastmail.com" {
		t.Fatalf("email start = %q", got)
	}
}

func TestRedirectToAnotherSiteIsRefused(t *testing.T) {
	d := NewDAV(nil, "https://caldav.icloud.com", nil, "t", nil)
	for host, want := range map[string]bool{"p52-caldav.icloud.com": true, "icloud.com": true, "evil.example": false, "caldav.icloud.com.evil.example": false} {
		if d.sameSite(host) != want {
			t.Errorf("sameSite(%s) = %v", host, !want)
		}
	}
	// Under a public suffix, only the typed host and its subdomains.
	nas := NewDAV(nil, "https://mynas.synology.me", nil, "t", nil)
	for host, want := range map[string]bool{"mynas.synology.me": true, "dav.mynas.synology.me": true, "evil.synology.me": false, "synology.me": false} {
		if nas.sameSite(host) != want {
			t.Errorf("sameSite(%s) from mynas.synology.me = %v", host, !want)
		}
	}
	co := NewDAV(nil, "https://dav.example.co.uk", nil, "t", nil)
	for host, want := range map[string]bool{"p1.example.co.uk": true, "evil.co.uk": false} {
		if co.sameSite(host) != want {
			t.Errorf("sameSite(%s) from dav.example.co.uk = %v", host, !want)
		}
	}
}

func TestRedirectToPlainHTTPIsRefused(t *testing.T) {
	var sent []string
	client := &http.Client{
		Transport:     redirectToHTTP(func(r *http.Request) { sent = append(sent, r.URL.String()) }),
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
	d := NewDAV(client, "https://dav.example.com/", func(h http.Header) { h.Set("Authorization", "secret") }, "t", nil)
	if _, err := d.Do(context.Background(), "PROPFIND", "https://dav.example.com/", nil, nil); reasonOf(err) != ReasonRedirect {
		t.Fatalf("downgrade = %v", err)
	}
	if len(sent) != 1 {
		t.Fatalf("sent = %v, want only the https request", sent)
	}
}

// redirectToHTTP answers every request with a 302 to the same host over http.
type redirectToHTTP func(*http.Request)

func (rt redirectToHTTP) RoundTrip(r *http.Request) (*http.Response, error) {
	rt(r)
	return &http.Response{StatusCode: http.StatusFound, Header: http.Header{"Location": {"http://dav.example.com/cal/"}}, Body: http.NoBody, Request: r}, nil
}

func TestPushWritesTimedTasks(t *testing.T) {
	forBothServers(t, func(t *testing.T, h *harness) {
		h.task("alice", "t1", map[string]any{"title": "Write report", "due": map[string]string{"date": "2026-11-03", "time": "09:00", "tz": "Europe/Berlin"}, "estimate_minutes": 45})
		h.task("alice", "t2", map[string]any{"title": "Buy milk", "due": map[string]string{"date": "2026-11-04"}})
		c := h.connect(false)
		n := h.cycle(c)
		if n.Written != 1 {
			t.Fatalf("counts = %+v", n)
		}
		body := h.srv.Get("work", "t1.ics")
		for _, want := range []string{"UID:t1", "SUMMARY:Write report", "DTSTART;TZID=Europe/Berlin:20261103T090000", "DTEND;TZID=Europe/Berlin:20261103T094500", "X-OPENTODO-TASK:t1"} {
			if !strings.Contains(body, want) {
				t.Fatalf("event lacks %q:\n%s", want, body)
			}
		}
		if h.srv.Get("work", "t2.ics") != "" {
			t.Fatal("a date-only task was written with the option off")
		}
		// Nothing changed: the next cycle writes nothing.
		puts := h.srv.Count("PUT")
		if n := h.cycle(h.conn(c.ID)); n.Written != 0 || h.srv.Count("PUT") != puts {
			t.Fatalf("second cycle = %+v", n)
		}
		// The option on: the date-only task becomes an all-day event.
		on := true
		if _, err := h.w.Store.Update(h.ctx, "alice", c.ID, Patch{IncludeDateOnly: &on}); err != nil {
			t.Fatal(err)
		}
		h.cycle(h.conn(c.ID))
		if body := h.srv.Get("work", "t2.ics"); !strings.Contains(body, "DTSTART;VALUE=DATE:20261104") {
			t.Fatalf("all-day event:\n%s", body)
		}
	})
}

func TestEventMovedInCalendarMovesTask(t *testing.T) {
	forBothServers(t, func(t *testing.T, h *harness) {
		h.task("alice", "t1", map[string]any{"title": "Write report", "due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
		c := h.connect(false)
		h.cycle(c)
		h.clock = h.clock.Add(time.Minute)
		h.srv.Put("work", "t1.ics", event("t1", "Write the report", "DTSTART:20261104T140000", "DTEND:20261104T153000", h.clock))
		h.clock = h.clock.Add(time.Minute)
		n := h.cycle(h.conn(c.ID))
		if n.Moved != 1 || n.Renamed != 1 || n.Written != 0 {
			t.Fatalf("counts = %+v", n)
		}
		task := h.get("alice", "t1")
		if d := due(task); d["date"] != "2026-11-04" || d["time"] != "14:00" || d["tz"] != "" {
			t.Fatalf("due = %v", d)
		}
		if string(task["estimate_minutes"]) != "90" || str(task["title"]) != "Write the report" {
			t.Fatalf("task = %s %s", task["estimate_minutes"], task["title"])
		}
		var device string
		if err := h.db.QueryRow(`SELECT device FROM ops WHERE entity_id = 't1' AND field = 'due' ORDER BY seq DESC LIMIT 1`).Scan(&device); err != nil || device != Device(c.ID) {
			t.Fatalf("device = %q %v", device, err)
		}
		// Stable afterwards: nothing more to apply or write.
		if n := h.cycle(h.conn(c.ID)); n.Moved != 0 || n.Written != 0 {
			t.Fatalf("third cycle = %+v", n)
		}
	})
}

func TestEventDeletedInCalendarUnschedulesTask(t *testing.T) {
	forBothServers(t, func(t *testing.T, h *harness) {
		h.task("alice", "t1", map[string]any{"title": "Call Ana", "due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
		c := h.connect(false)
		h.cycle(c)
		h.srv.Delete("work", "t1.ics")
		n := h.cycle(h.conn(c.ID))
		if n.Unscheduled != 1 {
			t.Fatalf("counts = %+v", n)
		}
		task := h.get("alice", "t1")
		if string(task["due"]) != "null" || str(task["title"]) != "Call Ana" || string(task["deleted_at"]) != "null" && len(task["deleted_at"]) != 0 {
			t.Fatalf("task = %v", task)
		}
		if h.srv.Get("work", "t1.ics") != "" {
			t.Fatal("the event was written again")
		}
	})
}

func TestCompletedTaskRemovesEvent(t *testing.T) {
	h := newHarness(t)
	h.task("alice", "t1", map[string]any{"title": "Call Ana", "due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
	c := h.connect(false)
	h.cycle(c)
	h.edit("alice", "t1", map[string]any{"completed_at": h.clock.UnixMilli()})
	if n := h.cycle(h.conn(c.ID)); n.Removed != 1 || len(h.srv.Members("work")) != 0 {
		t.Fatalf("counts = %+v members = %v", n, h.srv.Members("work"))
	}
}

func TestConflictNewestChangeWins(t *testing.T) {
	forBothServers(t, func(t *testing.T, h *harness) {
		h.task("alice", "t1", map[string]any{"title": "Plan", "due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
		h.task("alice", "t2", map[string]any{"title": "Review", "due": map[string]string{"date": "2026-11-03", "time": "11:00"}})
		c := h.connect(false)
		h.cycle(c)
		// t1: the event moves first, the task later → the task wins.
		h.clock = h.clock.Add(time.Minute)
		h.srv.Put("work", "t1.ics", event("t1", "Plan", "DTSTART:20261103T100000", "DTEND:20261103T103000", h.clock))
		h.clock = h.clock.Add(time.Minute)
		h.edit("alice", "t1", map[string]any{"due": map[string]string{"date": "2026-11-03", "time": "16:00"}})
		// t2: the task moves first, the event later → the event wins.
		h.edit("alice", "t2", map[string]any{"due": map[string]string{"date": "2026-11-03", "time": "17:00"}})
		h.clock = h.clock.Add(time.Minute)
		h.srv.Put("work", "t2.ics", event("t2", "Review", "DTSTART:20261103T080000", "DTEND:20261103T083000", h.clock))
		n := h.cycle(h.conn(c.ID))
		if n.Conflicts != 1 || n.Moved != 1 {
			t.Fatalf("counts = %+v", n)
		}
		if d := due(h.get("alice", "t1")); d["time"] != "16:00" || !strings.Contains(h.srv.Get("work", "t1.ics"), "DTSTART:20261103T160000") {
			t.Fatalf("t1 = %v\n%s", d, h.srv.Get("work", "t1.ics"))
		}
		if d := due(h.get("alice", "t2")); d["time"] != "08:00" {
			t.Fatalf("t2 = %v", d)
		}
	})
}

func TestExistingEventIsAdoptedAndServerWithoutETags(t *testing.T) {
	h := newHarness(t)
	h.srv.NoETagOnPut = true
	h.task("alice", "t1", map[string]any{"title": "Plan", "due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
	// An event at the task's address already exists (a link lost in a restore).
	h.srv.Put("work", "t1.ics", event("t1", "Old", "DTSTART:20261101T090000", "DTEND:20261101T093000", h.clock.Add(-time.Hour)))
	c := h.connect(false)
	if n := h.cycle(c); n.Written != 1 || !strings.Contains(h.srv.Get("work", "t1.ics"), "SUMMARY:Plan") {
		t.Fatalf("counts = %+v\n%s", n, h.srv.Get("work", "t1.ics"))
	}
	// Without an ETag from PUT, the next cycles learn it and change nothing.
	puts := h.srv.Count("PUT")
	for i := range 2 {
		if n := h.cycle(h.conn(c.ID)); n.Moved != 0 || n.Written != 0 || n.Conflicts != 0 {
			t.Fatalf("cycle %d = %+v", i, n)
		}
	}
	if h.srv.Count("PUT") != puts {
		t.Fatal("unchanged events were written again")
	}
}

func TestEncryptedAccountKeepsTitles(t *testing.T) {
	h := newHarness(t)
	if _, err := h.db.Exec(`INSERT INTO encryption_keys(user_id, version, kdf, salt, iterations, wrapped_passphrase, wrapped_recovery, created_at, updated_at)
		VALUES('alice', 1, 1, 's', 1, 'p', 'r', 1, 1)`); err != nil {
		t.Fatal(err)
	}
	h.task("alice", "t1", map[string]any{"title": "Secret plan", "due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
	c := h.connect(false)
	h.cycle(c)
	if body := h.srv.Get("work", "t1.ics"); !strings.Contains(body, "SUMMARY:Encrypted item") || strings.Contains(body, "Secret") {
		t.Fatalf("event:\n%s", body)
	}
	h.clock = h.clock.Add(time.Minute)
	h.srv.Put("work", "t1.ics", event("t1", "Renamed", "DTSTART:20261103T100000", "DTEND:20261103T103000", h.clock))
	if n := h.cycle(h.conn(c.ID)); n.Renamed != 0 || n.Moved != 1 || str(h.get("alice", "t1")["title"]) != "Secret plan" {
		t.Fatalf("counts = %+v title = %s", n, h.get("alice", "t1")["title"])
	}
}

func TestFailuresBackOffAndStop(t *testing.T) {
	h := newHarness(t)
	c := h.connect(false)
	if err := h.w.Secrets.Set(c.ID, "revoked"); err != nil {
		t.Fatal(err)
	}
	if _, err := h.w.Cycle(h.ctx, c); reasonOf(err) != "" && err.(*CycleError).Reason != ReasonUnauthorized {
		t.Fatalf("err = %v", err)
	}
	if got := h.conn(c.ID); got.State() != StateReconnect || got.StoppedReason != ReasonUnauthorized {
		t.Fatalf("state = %s %q", got.State(), got.StoppedReason)
	}
	// A server that is gone: retried with a doubling wait.
	if err := h.w.Secrets.Set(c.ID, h.srv.Password); err != nil {
		t.Fatal(err)
	}
	if err := h.w.Store.Resume(h.ctx, c.ID); err != nil {
		t.Fatal(err)
	}
	h.srv.Close()
	_, _ = h.w.Cycle(h.ctx, h.conn(c.ID))
	first := h.conn(c.ID)
	if first.State() != StateFailed || first.BackoffSeconds != int64(BackoffStart/time.Second) || first.NextSyncAt != h.clock.Add(BackoffStart).UnixMilli() {
		t.Fatalf("after one failure = %+v", first)
	}
	_, _ = h.w.Cycle(h.ctx, first)
	if second := h.conn(c.ID); second.BackoffSeconds != int64(2*BackoffStart/time.Second) {
		t.Fatalf("after two failures = %d", second.BackoffSeconds)
	}
}

// A calendar that refuses to write a task's event (Fastmail answers 405 to a
// read-only app password, others 403) stops the connection with
// write_refused in reconnect; a new password resumes it (GitHub issue 3043).
func TestRefusedWriteAsksToReconnect(t *testing.T) {
	for _, status := range []int{http.StatusMethodNotAllowed, http.StatusForbidden} {
		h := newHarness(t)
		h.task("alice", "t1", map[string]any{"title": "Write report", "due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
		c := h.connect(false)
		h.srv.RefuseWrites = status
		_, err := h.w.Cycle(h.ctx, c)
		if ce, ok := err.(*CycleError); !ok || ce.Reason != ReasonWriteRefused {
			t.Fatalf("%d: err = %v", status, err)
		}
		got := h.conn(c.ID)
		if got.State() != StateReconnect || got.StoppedReason != ReasonWriteRefused {
			t.Fatalf("%d: state = %s %q", status, got.State(), got.StoppedReason)
		}
		h.srv.RefuseWrites = 0
		if err := h.w.Store.Resume(h.ctx, c.ID); err != nil {
			t.Fatal(err)
		}
		if n := h.cycle(h.conn(c.ID)); n.Written != 1 || h.conn(c.ID).State() != StateOK {
			t.Fatalf("%d: after reconnecting = %+v %s", status, n, h.conn(c.ID).State())
		}
	}
}

func TestMissingTargetStops(t *testing.T) {
	h := newHarness(t)
	c := h.connect(false)
	h.srv.RemoveCalendar("work")
	_, _ = h.w.Cycle(h.ctx, c)
	if got := h.conn(c.ID); got.StoppedReason != ReasonCalendarMissing || got.State() != StateStopped {
		t.Fatalf("state = %s %q", got.State(), got.StoppedReason)
	}
}

// Notes reach the event, also when they are added or changed after it was
// written, and the event links to its task (GitHub issue 1231).
func TestNotesChangeRewritesEventWithTaskLink(t *testing.T) {
	forBothServers(t, func(t *testing.T, h *harness) {
		h.w.BaseURL = "https://todo.example"
		h.task("alice", "t1", map[string]any{"title": "Trip", "start": "2026-11-03", "span": true, "due": map[string]string{"date": "2026-11-05"}})
		c := h.connect(true)
		if n := h.cycle(c); n.Written != 1 {
			t.Fatalf("first cycle = %+v", n)
		}
		body := h.srv.Get("work", "t1.ics")
		if !strings.Contains(body, "URL:https://todo.example/task/t1") || strings.Contains(body, "DESCRIPTION") {
			t.Fatalf("first event:\n%s", body)
		}
		h.edit("alice", "t1", map[string]any{"description": "Pack the tent"})
		if n := h.cycle(h.conn(c.ID)); n.Written != 1 {
			t.Fatalf("after the notes changed = %+v", n)
		}
		if body := h.srv.Get("work", "t1.ics"); !strings.Contains(body, "DESCRIPTION:Pack the tent") || !strings.Contains(body, "DTSTART;VALUE=DATE:20261103") {
			t.Fatalf("rewritten event:\n%s", body)
		}
		// Nothing changed since: nothing is written, and the event is not read back as a change.
		puts := h.srv.Count("PUT")
		if n := h.cycle(h.conn(c.ID)); n.Written != 0 || n.Moved != 0 || n.Renamed != 0 || h.srv.Count("PUT") != puts {
			t.Fatalf("third cycle = %+v", n)
		}
	})
}

// A link stored before the body hash existed is written again once, then left alone.
func TestLinkWithoutBodyIsRewrittenOnce(t *testing.T) {
	forBothServers(t, func(t *testing.T, h *harness) {
		h.task("alice", "t1", map[string]any{"title": "Write report", "description": "Outline", "due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
		c := h.connect(false)
		h.cycle(c)
		if _, err := h.w.Store.db.Exec(`UPDATE calsync_links SET snapshot = json_remove(snapshot, '$.body')`); err != nil {
			t.Fatal(err)
		}
		if n := h.cycle(h.conn(c.ID)); n.Written != 1 {
			t.Fatalf("upgrade cycle = %+v", n)
		}
		if n := h.cycle(h.conn(c.ID)); n.Written != 0 {
			t.Fatalf("after the upgrade = %+v", n)
		}
	})
}

// GitHub issue 1573: Google keeps a deleted event in its Bin for 30 days and
// refuses a new event with its UID (409). A task whose event was removed, by
// OpenTodo or in the calendar, and that is written again gets a new UID instead
// of failing every cycle; later changes rewrite that same event.
func TestUIDInTheBinGetsANewEvent(t *testing.T) {
	h := newHarness(t)
	h.srv.KeepDeletedUIDs = true
	h.task("alice", "t1", map[string]any{"title": "Call Ana", "due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
	h.task("alice", "t2", map[string]any{"title": "Plan", "due": map[string]string{"date": "2026-11-03", "time": "11:00"}})
	c := h.connect(false)
	h.cycle(c)
	// t1 done: its event goes to the Bin. t2's event deleted in the calendar: t2 is unscheduled.
	h.edit("alice", "t1", map[string]any{"completed_at": h.clock.UnixMilli()})
	h.srv.Delete("work", "t2.ics")
	if n := h.cycle(h.conn(c.ID)); n.Removed != 1 || n.Unscheduled != 1 {
		t.Fatalf("counts = %+v", n)
	}
	// t1 reopened, t2 dated again: both are written again.
	h.edit("alice", "t1", map[string]any{"completed_at": nil})
	h.edit("alice", "t2", map[string]any{"due": map[string]string{"date": "2026-11-05", "time": "10:00"}})
	n, err := h.w.Cycle(h.ctx, h.conn(c.ID))
	if err != nil || n.Written != 2 {
		t.Fatalf("cycle = %+v, %v", n, err)
	}
	members := h.srv.Members("work")
	if len(members) != 2 {
		t.Fatalf("members = %v", members)
	}
	for _, m := range members {
		if !strings.HasPrefix(m, "t1-") && !strings.HasPrefix(m, "t2-") {
			t.Fatalf("member %q kept the binned address", m)
		}
		if uid := strings.TrimSuffix(m, ".ics"); !strings.Contains(h.srv.Get("work", m), "UID:"+uid+"\r\n") {
			t.Fatalf("%s:\n%s", m, h.srv.Get("work", m))
		}
	}
	// A later change rewrites the same event, UID kept; a move in the calendar moves the task.
	h.edit("alice", "t1", map[string]any{"title": "Call Ana back"})
	h.cycle(h.conn(c.ID))
	var t1 string
	for _, m := range h.srv.Members("work") {
		if strings.HasPrefix(m, "t1-") {
			t1 = m
		}
	}
	if body := h.srv.Get("work", t1); !strings.Contains(body, "SUMMARY:Call Ana back") || !strings.Contains(body, "UID:"+strings.TrimSuffix(t1, ".ics")) {
		t.Fatalf("%s:\n%s", t1, body)
	}
	if len(h.srv.Members("work")) != 2 {
		t.Fatalf("members = %v", h.srv.Members("work"))
	}
	h.clock = h.clock.Add(time.Minute)
	h.srv.Put("work", t1, event(strings.TrimSuffix(t1, ".ics"), "Call Ana back", "DTSTART:20261104T140000", "DTEND:20261104T143000", h.clock))
	h.clock = h.clock.Add(time.Minute)
	if n := h.cycle(h.conn(c.ID)); n.Moved != 1 {
		t.Fatalf("counts = %+v", n)
	}
	if d := due(h.get("alice", "t1")); d["date"] != "2026-11-04" || d["time"] != "14:00" {
		t.Fatalf("due = %v", d)
	}
}

// GitHub issue 3061: Google answers 409 to a replace that turns an all-day
// event into a timed one. The event is written anew instead of the cycle
// failing with http_409 every time.
func TestKindChangeRefusedWritesTheEventAnew(t *testing.T) {
	h := newHarness(t)
	h.srv.RefuseKindChange, h.srv.KeepDeletedUIDs = true, true
	h.task("alice", "t1", map[string]any{"title": "Call Ana", "due": map[string]string{"date": "2026-11-03"}})
	c := h.connect(true)
	h.cycle(c)
	if body := h.srv.Get("work", "t1.ics"); !strings.Contains(body, "VALUE=DATE:") {
		t.Fatalf("not all-day:\n%s", body)
	}
	h.edit("alice", "t1", map[string]any{"due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
	n, err := h.w.Cycle(h.ctx, h.conn(c.ID))
	if err != nil || n.Written != 1 || n.Partial {
		t.Fatalf("cycle = %+v, %v", n, err)
	}
	members := h.srv.Members("work")
	if len(members) != 1 || !strings.HasPrefix(members[0], "t1-") {
		t.Fatalf("members = %v", members)
	}
	if body := h.srv.Get("work", members[0]); !strings.Contains(body, "T090000") {
		t.Fatalf("not timed:\n%s", body)
	}
	if n := h.cycle(h.conn(c.ID)); n.Written != 0 {
		t.Fatalf("after = %+v", n)
	}

}
