package agenttools

import (
	"context"
	"encoding/json"
	"fmt"
	"testing"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Objectives, frames and slots through MCP (OpenSpec change mcp-plan-writes, #3345).

func firstID(t *testing.T, out map[string]any) string {
	t.Helper()
	items, _ := out["results"].([]map[string]any)
	if len(items) == 0 {
		t.Fatalf("no results: %v", out)
	}
	id, _ := items[0]["id"].(string)
	return id
}

func TestObjectiveWriteTools(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")

	// Scenario: An assistant adds a weekly objective.
	out := f.mustCall(c, "create_objective", map[string]any{"title": "Ship the 1.0 release", "period": "2026-W53"})
	id := firstID(t, out)
	if out["write_id"] == nil {
		t.Fatalf("no write_id: %v", out)
	}
	o := f.entity("u1", "objective", id)
	if o.String("title") != "Ship the 1.0 release" || o.String("period") != "2026-W53" || o.Number("done_at") != 0 || o.Deleted() {
		t.Fatalf("stored objective = %v", o)
	}

	// Scenario: The sixth open objective.
	for i := range 5 {
		f.mustCall(c, "create_objective", map[string]any{"title": fmt.Sprintf("Q1 goal %d", i), "period": "2027-Q1"})
	}
	before := f.opCount()
	if _, err := f.call(c, "create_objective", map[string]any{"title": "One more", "period": "2027-Q1"}); toolCode(err) != "too_many_objectives" {
		t.Fatalf("sixth create: %v", err)
	}
	if _, err := f.call(c, "update_objective", map[string]any{"id": id, "period": "2027-Q1"}); toolCode(err) != "too_many_objectives" {
		t.Fatalf("move into a full period: %v", err)
	}
	// Done, it may move; reopened there, it would be a sixth.
	f.mustCall(c, "update_objective", map[string]any{"id": id, "done": true})
	f.mustCall(c, "update_objective", map[string]any{"id": id, "period": "2027-Q1"})
	if _, err := f.call(c, "update_objective", map[string]any{"id": id, "done": false}); toolCode(err) != "too_many_objectives" {
		t.Fatalf("reopen into a full period: %v", err)
	}
	if o = f.entity("u1", "objective", id); o.String("period") != "2027-Q1" || o.Number("done_at") == 0 {
		t.Fatalf("after the refusals = %v", o)
	}
	_ = before

	// Rename and reorder; the same values again change nothing.
	f.mustCall(c, "update_objective", map[string]any{"id": id, "title": "Ship 1.0", "position": 3})
	if same := f.mustCall(c, "update_objective", map[string]any{"id": id, "title": "Ship 1.0"}); same["changed"] != 0 {
		t.Fatalf("unchanged = %v", same)
	}

	// Invalid values and other accounts' objectives.
	f.put("u2", "objective", "theirs", map[string]any{"title": "Theirs", "period": "2027-Q1", "done_at": 0, "created_at": 1})
	n := f.opCount()
	for _, a := range []struct {
		tool string
		args map[string]any
	}{
		{"create_objective", map[string]any{"title": "Monthly", "period": "2027-01"}},
		{"create_objective", map[string]any{"title": "Two\nlines", "period": "2027-W02"}},
		{"create_objective", map[string]any{"title": "   ", "period": "2027-W02"}},
		{"create_objective", map[string]any{"title": "No period"}},
		{"update_objective", map[string]any{"id": "theirs", "title": "Mine now"}},
		{"update_objective", map[string]any{"id": id}},
		{"trash_objective", map[string]any{"id": "theirs"}},
	} {
		if _, err := f.call(c, a.tool, a.args); err == nil {
			t.Fatalf("%s(%v) accepted", a.tool, a.args)
		}
	}
	if f.opCount() != n {
		t.Fatal("a refused call wrote")
	}

	f.mustCall(c, "trash_objective", map[string]any{"id": id})
	if !f.entity("u1", "objective", id).Deleted() {
		t.Fatal("objective not trashed")
	}
	if _, err := f.call(c, "trash_objective", map[string]any{"id": id}); toolCode(err) != "not_found" {
		t.Fatalf("trash twice: %v", err)
	}
}

func TestFrameWriteTools(t *testing.T) {
	f := newFixture(t)
	x := NewExclusions(f.db)
	f.reg = New(f.sync, Options{Now: func() time.Time { return f.clock }, Limits: NewLimiter(func() time.Time { return f.clock }), Exclusions: x})
	c := agent("u1")
	f.put("u1", "project", "work", map[string]any{"name": "Work", "color": "#2563eb", "position": 1, "created_at": 1})
	f.put("u1", "project", "secret", map[string]any{"name": "Secret", "color": "#2563eb", "position": 2, "created_at": 1})
	f.put("u1", "label", "focus", map[string]any{"name": "focus", "color": "#2563eb", "created_at": 1})
	if err := x.Set(context.Background(), "u1", "secret", true, nil); err != nil {
		t.Fatal(err)
	}

	// Scenario: A frame for deep work.
	out := f.mustCall(c, "create_frame", map[string]any{"title": "Deep work", "weekdays": []int{5, 1, 2, 3, 4}, "start": "09:00", "end": "11:00", "source": "project:work"})
	id := firstID(t, out)
	fr := f.entity("u1", "frame", id)
	if fr.String("weekdays") != "1,2,3,4,5" || fr.String("start") != "09:00" || fr.String("end") != "11:00" || fr.String("source") != "project:work" || fr.String("color") != "#64748b" {
		t.Fatalf("stored frame = %v", fr)
	}
	occ := f.mustCall(c, "list_frames", map[string]any{"from": "2026-10-12", "to": "2026-10-18"})
	if b, _ := json.Marshal(occ["occurrences"]); len(occ["occurrences"].([]frameOccurrenceOut)) != 5 {
		t.Fatalf("occurrences = %s", b)
	}

	// Scenario: Invalid frame.
	n := f.opCount()
	for _, a := range []map[string]any{
		{"title": "Bad days", "weekdays": []int{0, 1}},
		{"title": "Twice", "weekdays": []int{1, 1}},
		{"title": "Backwards", "weekdays": []int{1}, "start": "11:00", "end": "09:00"},
		{"title": "Hidden", "weekdays": []int{1}, "source": "project:secret"},
		{"title": "Nowhere", "weekdays": []int{1}, "source": "project:nope"},
		{"title": "Odd", "weekdays": []int{1}, "source": "task:x"},
		{"title": "Dates", "weekdays": []int{1}, "from_date": "2026-11-01", "until_date": "2026-10-01"},
		{"title": "Colour", "weekdays": []int{1}, "color": "red"},
		{"weekdays": []int{1}},
	} {
		if _, err := f.call(c, "create_frame", a); err == nil {
			t.Fatalf("create_frame(%v) accepted", a)
		}
	}
	if _, err := f.call(c, "update_frame", map[string]any{"id": id, "end": "08:00"}); err == nil {
		t.Fatal("end before the stored start accepted")
	}
	if f.opCount() != n {
		t.Fatal("a refused call wrote")
	}

	f.mustCall(c, "update_frame", map[string]any{"id": id, "source": "label:focus", "until_date": "2026-12-31", "weekdays": []int{1, 3}})
	if fr = f.entity("u1", "frame", id); fr.String("source") != "label:focus" || fr.String("until_date") != "2026-12-31" || fr.String("weekdays") != "1,3" {
		t.Fatalf("updated frame = %v", fr)
	}
	f.mustCall(c, "update_frame", map[string]any{"id": id, "source": nil, "until_date": nil})
	if fr = f.entity("u1", "frame", id); fr.String("source") != "" || string(fr["until_date"]) != "null" {
		t.Fatalf("cleared frame = %v", fr)
	}
	f.mustCall(c, "trash_frame", map[string]any{"id": id})
	if !f.entity("u1", "frame", id).Deleted() {
		t.Fatal("frame not trashed")
	}

	// The live limit.
	for i := range 50 {
		f.put("u1", "frame", fmt.Sprintf("f%d", i), map[string]any{"title": "x", "weekdays": "1", "created_at": 1})
	}
	if _, err := f.call(c, "create_frame", map[string]any{"title": "51st", "weekdays": []int{1}}); toolCode(err) != "limit_reached" {
		t.Fatalf("51st frame: %v", err)
	}
}

func TestSlotWriteTools(t *testing.T) {
	f := newFixture(t)
	f.clock = time.Now()
	x := NewExclusions(f.db)
	f.reg = New(f.sync, Options{Now: func() time.Time { return f.clock }, Limits: NewLimiter(func() time.Time { return f.clock }), Exclusions: x})
	c := agent("u1")
	// Wednesday 2026-10-14; Friday 2026-10-16.
	f.task("u1", "reply", "Reply to Marco", map[string]any{"due": map[string]any{"date": "2026-10-16", "time": "10:00"}})
	f.task("u1", "invoice", "Send the invoice", map[string]any{"due": map[string]any{"date": "2026-10-14"}})
	f.put("u1", "slot", "admin", map[string]any{"title": "Admin", "date": "2026-10-14", "start": "16:00", "minutes": 45, "task_ids": []string{"invoice"}, "created_at": 1})

	// Scenario: Tasks into a slot.
	out := f.mustCall(c, "create_slot", map[string]any{"title": "Calls", "date": "2026-10-14", "start": "14:00", "minutes": 60, "task_ids": []string{"reply", "invoice"}})
	id := firstID(t, out)
	s := f.entity("u1", "slot", id)
	var list []string
	_ = json.Unmarshal(s["task_ids"], &list)
	if len(list) != 2 || s.String("start") != "14:00" || s.Number("minutes") != 60 {
		t.Fatalf("stored slot = %v", s)
	}
	for _, tid := range []string{"reply", "invoice"} {
		if d := taskDue(f.get("u1", tid)); d == nil || d.Date != "2026-10-14" || d.Time != nil {
			t.Fatalf("%s due = %v", tid, d)
		}
	}
	var admin []string
	_ = json.Unmarshal(f.entity("u1", "slot", "admin")["task_ids"], &admin)
	if len(admin) != 0 {
		t.Fatalf("admin still lists %v", admin)
	}

	// Scenario: Taken back.
	wid, _ := out["write_id"].(string)
	f.mustCall(c, "undo_write", map[string]any{"write_id": wid, "confirm": true})
	if !f.entity("u1", "slot", id).Deleted() {
		t.Fatal("undo left the slot")
	}
	if d := taskDue(f.get("u1", "reply")); d == nil || d.Date != "2026-10-16" || d.Time == nil {
		t.Fatalf("undo left reply due %v", d)
	}
	_ = json.Unmarshal(f.entity("u1", "slot", "admin")["task_ids"], &admin)
	if len(admin) != 1 {
		t.Fatalf("undo left admin with %v", admin)
	}

	// Moving a slot takes its shown tasks along; a kept-away task's id stays listed.
	f.ts = time.Now().UnixMilli() + 10_000 // after the undo's writes
	f.put("u1", "project", "secret", map[string]any{"name": "Secret", "color": "#2563eb", "position": 2, "created_at": 1})
	f.task("u1", "hidden", "Hidden", map[string]any{"project_id": "secret", "due": map[string]any{"date": "2026-10-14"}})
	f.put("u1", "slot", "admin", map[string]any{"task_ids": []string{"invoice", "hidden"}})
	if err := x.Set(context.Background(), "u1", "secret", true, nil); err != nil {
		t.Fatal(err)
	}
	f.mustCall(c, "update_slot", map[string]any{"id": "admin", "date": "2026-10-15", "task_ids": []string{"invoice", "reply"}})
	_ = json.Unmarshal(f.entity("u1", "slot", "admin")["task_ids"], &admin)
	if fmt.Sprint(admin) != "[invoice reply hidden]" {
		t.Fatalf("admin lists %v", admin)
	}
	for tid, want := range map[string]string{"invoice": "2026-10-15", "reply": "2026-10-15", "hidden": "2026-10-14"} {
		if d := taskDue(f.get("u1", tid)); d == nil || d.Date != want {
			t.Fatalf("%s due %v, want %s", tid, d, want)
		}
	}
	if _, err := f.call(c, "create_slot", map[string]any{"date": "2026-10-15", "task_ids": []string{"hidden"}}); toolCode(err) != "not_found" {
		t.Fatalf("kept-away task listed: %v", err)
	}

	// Scenario: A viewer's task.
	f.put("u1", "project", "house", map[string]any{"name": "House", "color": "#2563eb", "position": 3, "created_at": 1})
	f.task("u1", "paint", "Paint the hall", map[string]any{"project_id": "house", "due": map[string]any{"date": "2026-10-16"}})
	shareWith(f, "house", opsync.RoleViewer)
	c2 := agent("u2")
	mine := firstID(t, f.mustCall(c2, "create_slot", map[string]any{"date": "2026-10-14"}))
	n := f.opCount()
	if _, err := f.call(c2, "update_slot", map[string]any{"id": mine, "task_ids": []string{"paint"}}); toolCode(err) != "forbidden" {
		t.Fatalf("viewer's task: %v", err)
	}
	// Invalid values.
	for _, a := range []map[string]any{
		{"id": mine, "minutes": 20},
		{"id": mine, "minutes": 600},
		{"id": mine, "start": "25:00"},
		{"id": mine, "date": "2026-02-30"},
		{"id": mine, "task_ids": []string{"paint", "paint"}},
		{"id": mine, "color": "#fff"},
		{"id": "admin", "title": "Theirs"},
		{"id": mine},
	} {
		if _, err := f.call(c2, "update_slot", a); err == nil {
			t.Fatalf("update_slot(%v) accepted", a)
		}
	}
	if f.opCount() != n {
		t.Fatal("a refused call wrote")
	}
	// Already due that day, a viewer's task may be listed.
	f.mustCall(c2, "update_slot", map[string]any{"id": mine, "date": "2026-10-16", "task_ids": []string{"paint"}})

	f.mustCall(c, "trash_slot", map[string]any{"id": "admin"})
	if !f.entity("u1", "slot", "admin").Deleted() || taskDue(f.get("u1", "invoice")).Date != "2026-10-15" {
		t.Fatal("trash_slot did not leave the tasks on their day")
	}
}

// Scenario: Not for every caller.
func TestPlanWritesCallers(t *testing.T) {
	f := newFixture(t)
	frame := map[string]any{"title": "Deep work", "weekdays": []int{1}}
	read := Caller{UserID: "u1", TokenID: "rd", Scope: "read", OwnerAllowsWrites: true, UserAllowsWrites: true}
	if _, err := f.call(read, "create_frame", frame); toolCode(err) != DeniedByScope {
		t.Fatalf("read token: %v", err)
	}
	raw, _ := json.Marshal(frame)
	ctx := opsync.WithReach(context.Background(), []string{"ws"})
	for _, name := range []string{"create_objective", "update_objective", "trash_objective", "create_frame", "update_frame", "trash_frame", "create_slot", "update_slot", "trash_slot"} {
		if _, err := f.reg.Call(ctx, agent("u1"), name, raw); toolCode(err) != "token_restricted" {
			t.Fatalf("%s for a limited token: %v", name, err)
		}
	}
	enc := agent("u1")
	enc.Encrypted = true
	if _, err := f.call(enc, "create_frame", frame); toolCode(err) != "encryption_enabled" {
		t.Fatalf("plaintext on an encrypted account: %v", err)
	}
	if _, err := f.call(enc, "create_objective", map[string]any{"title": "Plain", "period": "2027-Q1"}); toolCode(err) != "encryption_enabled" {
		t.Fatalf("plaintext objective on an encrypted account: %v", err)
	}
	if f.opCount() != 0 {
		t.Fatal("a refused call wrote")
	}
}
