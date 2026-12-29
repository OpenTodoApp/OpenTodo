package calsync

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/calsync/calsynctest"
)

// writes counts the requests that change a calendar account.
func writes(srv *calsynctest.Server) int {
	n := 0
	for _, m := range []string{http.MethodPut, http.MethodDelete, http.MethodPost, http.MethodPatch, "MOVE", "COPY", "PROPPATCH", "MKCALENDAR", "MKCOL"} {
		n += srv.Count(m)
	}
	return n
}

func (h *harness) shownNames() map[string]bool {
	h.t.Helper()
	managed, err := h.w.Feeds.Managed(h.ctx, "alice")
	if err != nil {
		h.t.Fatal(err)
	}
	out := map[string]bool{}
	for _, m := range managed {
		out[m.Name] = true
	}
	return out
}

// TestReadOnlyConnectionOnlyReads (calsync-read-only, scenario "Read-only app
// password"): a connection that writes tasks into no calendar shows the chosen
// calendars and never sends a request that changes the account, while tasks
// with dates exist.
func TestReadOnlyConnectionOnlyReads(t *testing.T) {
	h := newHarness(t)
	h.srv.AddCalendar("family", &calsynctest.Calendar{Name: "Family", Color: "#FF0000"})
	h.srv.Put("family", "dentist.ics", event("dentist", "Dentist", "DTSTART:20261103T090000Z", "DTEND:20261103T100000Z", h.clock))
	h.task("alice", "t1", map[string]any{"title": "Write report", "due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
	base, d, err := h.w.DiscoverCalDAV(h.ctx, h.srv.URL, h.srv.User, h.srv.Password)
	if err != nil {
		t.Fatal(err)
	}
	c, err := h.w.Store.Create(h.ctx, &Connection{UserID: "alice", Provider: ProviderCalDAV, Name: "Fake", ServerURL: base, Username: h.srv.User,
		PrincipalURL: d.Principal, HomeURL: d.Home, Calendars: d.Calendars})
	if err != nil {
		t.Fatal(err)
	}
	if err := h.w.Secrets.Set(c.ID, h.srv.Password); err != nil {
		t.Fatal(err)
	}
	if c.State() != StateChoose {
		t.Fatalf("new connection state = %q", c.State())
	}
	yes, reads := true, []string{h.srv.CalendarURL("family")}
	if c, err = h.w.Store.Update(h.ctx, "alice", c.ID, Patch{ReadOnly: &yes, ReadURLs: &reads}); err != nil {
		t.Fatal(err)
	}
	if !c.ReadOnly || c.TargetURL != "" || c.State() == StateChoose {
		t.Fatalf("read-only connection = %+v state %q", c, c.State())
	}
	due, err := h.w.Store.Due(h.ctx, 10)
	if err != nil || len(due) != 1 {
		t.Fatalf("due = %d %v, want the read-only connection", len(due), err)
	}
	h.cycle(h.conn(c.ID))
	h.clock = h.clock.Add(time.Hour)
	h.edit("alice", "t1", map[string]any{"due": map[string]string{"date": "2026-11-05", "time": "10:00"}})
	h.cycle(h.conn(c.ID))
	if n := writes(h.srv); n != 0 {
		t.Fatalf("a read-only connection sent %d writing requests", n)
	}
	if got := h.conn(c.ID); got.State() != StateOK || got.LastError != "" {
		t.Fatalf("state = %q error %q", got.State(), got.LastError)
	}
	if !h.shownNames()["Fake · Family"] {
		t.Fatalf("Family not shown: %v", h.shownNames())
	}
	if links, _ := h.w.Store.Links(h.ctx, c.ID); len(links) != 0 {
		t.Fatalf("links = %d, want none", len(links))
	}
}

// TestTargetToReadOnly (scenario "From a target to None"): the events written
// stay, later cycles neither write nor remove anything, and a moved event no
// longer moves its task.
func TestTargetToReadOnly(t *testing.T) {
	h := newHarness(t)
	h.task("alice", "t1", map[string]any{"title": "Write report", "due": map[string]string{"date": "2026-11-03", "time": "09:00"}})
	c := h.connect(false)
	h.cycle(c)
	if len(h.srv.Members("work")) != 1 {
		t.Fatalf("work = %v", h.srv.Members("work"))
	}
	// A refused write stopped it before (a read-only password): None resumes it.
	if _, err := h.db.Exec(`UPDATE calsync_connections SET stopped_reason = ? WHERE id = ?`, ReasonWriteRefused, c.ID); err != nil {
		t.Fatal(err)
	}
	edits := true
	if _, err := h.w.Store.Update(h.ctx, "alice", c.ID, Patch{EditEvents: &edits}); err != nil {
		t.Fatal(err)
	}
	before := writes(h.srv)
	yes := true
	c, err := h.w.Store.Update(h.ctx, "alice", c.ID, Patch{ReadOnly: &yes})
	if err != nil {
		t.Fatal(err)
	}
	if c.StoppedReason != "" || c.EditEvents || c.AssistantEdits || c.TargetURL != "" {
		t.Fatalf("after None: %+v", c)
	}
	h.clock = h.clock.Add(time.Minute)
	h.srv.Put("work", "t1.ics", event("t1", "Write the report", "DTSTART:20261104T140000", "DTEND:20261104T153000", h.clock))
	h.clock = h.clock.Add(time.Minute)
	h.edit("alice", "t1", map[string]any{"title": "Write the summary"})
	h.cycle(h.conn(c.ID))
	h.cycle(h.conn(c.ID))
	if n := writes(h.srv); n != before {
		t.Fatalf("writing requests %d → %d after None", before, n)
	}
	if len(h.srv.Members("work")) != 1 {
		t.Fatalf("the event written before was removed: %v", h.srv.Members("work"))
	}
	task := h.get("alice", "t1")
	if d := due(task); d["date"] != "2026-11-03" || d["time"] != "09:00" || str(task["title"]) != "Write the summary" {
		t.Fatalf("task followed the event: %v %s", d, task["title"])
	}
	// A row written behind the store's back still reads as edits off.
	if _, err := h.db.Exec(`INSERT OR REPLACE INTO calsync_event_edit(connection_id, assistants) VALUES(?, 1)`, c.ID); err != nil {
		t.Fatal(err)
	}
	if got := h.conn(c.ID); got.EditEvents || got.AssistantEdits {
		t.Fatalf("read-only connection edits events: %+v", got)
	}
	// Choosing a calendar again ends read-only.
	target := h.srv.CalendarURL("work")
	if c, err = h.w.Store.Update(h.ctx, "alice", c.ID, Patch{TargetURL: &target}); err != nil {
		t.Fatal(err)
	}
	if c.ReadOnly || c.TargetURL != target {
		t.Fatalf("after a target: %+v", c)
	}
}

// TestReadOnlyClientsRefuseWrites: the clients of a read-only connection
// refuse, before sending, every request but a reading one.
func TestReadOnlyClientsRefuseWrites(t *testing.T) {
	h := newHarness(t)
	c := h.connect(false)
	yes := true
	c, err := h.w.Store.Update(h.ctx, "alice", c.ID, Patch{ReadOnly: &yes})
	if err != nil {
		t.Fatal(err)
	}
	dav, err := h.w.Client(h.ctx, c)
	if err != nil {
		t.Fatal(err)
	}
	for _, m := range []string{http.MethodPut, http.MethodDelete, http.MethodPost, "MOVE", "PROPPATCH", "MKCALENDAR"} {
		_, err := dav.DoOnce(h.ctx, m, h.srv.CalendarURL("work")+"x.ics", nil, []byte("x"))
		if e, ok := errors.AsType[*Error](err); !ok || e.Reason != ReasonReadOnly {
			t.Fatalf("%s: err = %v", m, err)
		}
	}
	if _, err := dav.Do(h.ctx, "PROPFIND", h.srv.CalendarURL("work"), map[string]string{"Depth": "0"}, nil); err != nil {
		t.Fatalf("PROPFIND refused: %v", err)
	}
	if n := writes(h.srv); n != 0 {
		t.Fatalf("%d writing requests reached the server", n)
	}

	var sent atomic.Int32
	graph := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		sent.Add(1)
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte("{}"))
	}))
	defer graph.Close()
	g := NewGraph(graph.Client(), graph.URL, "token", "test", nil)
	g.ReadOnly = true
	for _, m := range []string{http.MethodPost, http.MethodPatch, http.MethodDelete, http.MethodPut} {
		_, err := g.do(context.Background(), m, "/me/events", nil, map[string]string{})
		if e, ok := errors.AsType[*Error](err); !ok || e.Reason != ReasonReadOnly {
			t.Fatalf("Graph %s: err = %v", m, err)
		}
	}
	if _, err := g.do(context.Background(), http.MethodGet, "/me/calendars", nil, nil); err != nil {
		t.Fatalf("Graph GET refused: %v", err)
	}
	if sent.Load() != 1 {
		t.Fatalf("%d Graph requests reached the server, want the GET only", sent.Load())
	}
}
