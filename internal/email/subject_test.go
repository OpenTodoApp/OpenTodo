package email

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// A subject the user wrote is read as a quick-add line; a forwarded one is not
// (OpenSpec change capture-everywhere, D6). The harness clock is Friday 2026-10-09.
func TestWrittenSubjectIsAQuickAddLine(t *testing.T) {
	h := newHarness(t)
	in := h.inbox("alice")
	home := ids.New()
	str := func(s string) json.RawMessage { b, _ := json.Marshal(s); return b }
	if _, err := h.sync.ApplyStrict(h.ctx, "alice", []opsync.Op{
		{ID: ids.New(), Entity: "project", EntityID: home, Field: "name", Value: str("Home"), TS: 1, Device: "d"},
	}); err != nil {
		t.Fatal(err)
	}
	send := func(id, subject string) opsync.Entity {
		t.Helper()
		if out, err := h.proc.Process(h.ctx, message(in.Secret, id, "Alice <alice@example.org>", subject, "body")); err != nil || out != Created {
			t.Fatalf("%s: %s, %v", subject, out, err)
		}
		for _, task := range h.tasks("alice") {
			if opsync.StringOf(task["id"]) == TaskID("alice", id) {
				return task
			}
		}
		t.Fatalf("%s: no task", subject)
		return nil
	}

	tires := send("<a@x>", "Rotate tires Monday p2")
	if got := opsync.StringOf(tires["title"]); got != "Rotate tires" {
		t.Errorf("title = %q", got)
	}
	if got := string(tires["priority"]); got != "2" {
		t.Errorf("priority = %s", got)
	}
	var due struct{ Date string }
	_ = json.Unmarshal(tires["due"], &due)
	if due.Date != "2026-10-12" {
		t.Errorf("due = %s", tires["due"])
	}

	plumber := send("<b@x>", "Call plumber #home tomorrow")
	if got := opsync.StringOf(plumber["project_id"]); got != home {
		t.Errorf("project = %q, want Home", got)
	}

	unknown := send("<c@x>", "Water plants #garden tomorrow")
	if got := opsync.StringOf(unknown["title"]); got != "Water plants #garden" {
		t.Errorf("title = %q: an unknown project stays in the title", got)
	}

	fwd := send("<d@x>", "Fwd: Meeting tomorrow at 3pm")
	if got := opsync.StringOf(fwd["title"]); got != "Meeting tomorrow at 3pm" {
		t.Errorf("forwarded title = %q", got)
	}
	if got := string(fwd["due"]); got != "" && got != "null" {
		t.Errorf("forwarded due = %s, want none", got)
	}

	remind := send("<e@x>", "Pay rent tomorrow remind me at 8")
	if got := opsync.StringOf(remind["title"]); got != "Pay rent tomorrow remind me at 8" {
		t.Errorf("a subject with a reminder stays whole, got %q", got)
	}
}

// A subject longer than a title stays the title: read as a quick-add line, one
// of a megabyte with quotes kept the server busy for hours.
func TestLongSubjectIsNotRead(t *testing.T) {
	if got := writtenSubject(strings.Repeat(`"a" `, 50_000) + "tomorrow"); got != "" {
		t.Errorf("a subject of %d characters is read", len(got))
	}
	line := "Call Anna tomorrow " + strings.Repeat("é", MaxTitleRunes-19)
	if writtenSubject(line) != line {
		t.Error("a subject as long as a title is not read")
	}
}
