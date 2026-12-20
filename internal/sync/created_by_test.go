package sync

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
)

// OpenSpec change task-created-by, design D2: server-side creations are stamped.
func TestStampCreatedBy(t *testing.T) {
	op := func(id, entity, entityID, field, value string) Op {
		return Op{ID: id, Entity: entity, EntityID: entityID, Field: field, Value: json.RawMessage(value), TS: 42, Device: "server"}
	}
	in := []Op{
		op("a1", "task", "new", "created_at", "5"),
		op("a2", "task", "new", "title", `"x"`),
		op("b1", "task", "record", "created_at", "5"),
		op("b2", "task", "record", "created_by", "null"),
		op("c1", "task", "edited", "created_at", "5"),
		op("d1", "project", "p", "created_at", "5"),
		op("e1", "task", "title-only", "title", `"x"`),
	}
	out := StampCreatedBy("u1", in, map[string]bool{"edited": true})
	if len(in) != 7 || len(out) != 8 {
		t.Fatalf("out = %+v", out)
	}
	got := out[7]
	if got.EntityID != "new" || got.Field != "created_by" || string(got.Value) != `"u1"` || got.TS != 42 || got.Device != "server" {
		t.Fatalf("stamped op = %+v", got)
	}
	// Deterministic ids: a retried batch is a duplicate.
	if again := StampCreatedBy("u1", in, map[string]bool{"edited": true}); again[7].ID != got.ID {
		t.Fatal("stamped op id is not stable")
	}
	// Nothing to add: the same slice back.
	if res := StampCreatedBy("u1", in[4:], map[string]bool{"edited": true}); len(res) != 3 {
		t.Fatalf("plain batch = %v", res)
	}
}

// ApplyStrict stamps a creation, not a rewrite of an existing task's created_at.
func TestApplyStrictStampsCreationOnly(t *testing.T) {
	ctx := context.Background()
	s := newTestService(t)
	if _, err := s.ApplyStrict(ctx, "u1", []Op{op("a1", "task", "t", "created_at", "5", 100, "server"), op("a2", "task", "t", "title", `"Milk"`, 100, "server")}); err != nil {
		t.Fatal(err)
	}
	if e, _ := s.Get(ctx, "u1", "task", "t"); string(e["created_by"]) != `"u1"` {
		t.Fatalf("created_by = %s, want u1", e["created_by"])
	}
	// A legacy task (created without the field) keeps null when an edit rewrites created_at.
	if _, err := s.Apply(ctx, "u1", []Op{op("b1", "task", "old", "created_at", "5", 100, "A")}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.ApplyStrict(ctx, "u1", []Op{op("b2", "task", "old", "created_at", "6", 200, "server")}); err != nil {
		t.Fatal(err)
	}
	if e, _ := s.Get(ctx, "u1", "task", "old"); !IsNull(e["created_by"]) {
		t.Fatalf("legacy created_by = %s, want null", e["created_by"])
	}
}

// Design D3, D4: devices write created_by in the creating batch; it never changes after.
func TestCreatedBySetOnce(t *testing.T) {
	ctx := context.Background()
	s := newTestService(t)
	// Written by a device in the creating batch, in any order: accepted, not restamped.
	res, err := s.Apply(ctx, "u1", []Op{
		op("a1", "task", "t", "created_by", `"u1"`, 100, "A"),
		op("a2", "task", "t", "created_at", "5", 100, "A"),
	})
	if err != nil || len(res.Rejected) != 0 || res.Applied != 2 {
		t.Fatalf("creation = %+v, %v", res, err)
	}
	// The same value again is fine; another value or null is refused.
	if res, _ := s.Apply(ctx, "u1", []Op{op("b1", "task", "t", "created_by", `"u1"`, 200, "B")}); len(res.Rejected) != 0 {
		t.Fatalf("same value refused: %+v", res.Rejected)
	}
	for i, v := range []string{`"u2"`, `null`} {
		res, _ := s.Apply(ctx, "u1", []Op{op("c"+string(rune('0'+i)), "task", "t", "created_by", v, 300, "B")})
		if len(res.Rejected) != 1 || res.Rejected[0].Reason != ReasonCreatedBySet {
			t.Fatalf("change to %s = %+v", v, res.Rejected)
		}
	}
	if e, _ := s.Get(ctx, "u1", "task", "t"); string(e["created_by"]) != `"u1"` {
		t.Fatalf("created_by = %s after refused writes", e["created_by"])
	}
	// A task created without it does not gain one later.
	if _, err := s.Apply(ctx, "u1", []Op{op("d1", "task", "old", "created_at", "5", 100, "A")}); err != nil {
		t.Fatal(err)
	}
	if res, _ := s.Apply(ctx, "u1", []Op{op("d2", "task", "old", "created_by", `"u1"`, 200, "A")}); len(res.Rejected) != 1 || res.Rejected[0].Reason != ReasonCreatedBySet {
		t.Fatalf("late created_by = %+v", res.Rejected)
	}
	// REST: a strict batch that would change it is refused whole.
	_, err = s.ApplyStrict(ctx, "u1", []Op{op("e1", "task", "t", "title", `"x"`, 400, "server"), op("e2", "task", "t", "created_by", `"u2"`, 400, "server")})
	var rej *RejectedError
	if !errors.As(err, &rej) || rej.Reason != ReasonCreatedBySet {
		t.Fatalf("strict change = %v", err)
	}
}

// Design D5: an occurrence record carries its series' creator, not the completer.
func TestRecordCopiesSeriesCreatedBy(t *testing.T) {
	row := Entity{"title": json.RawMessage(`"Bins"`), "created_by": json.RawMessage(`"u1"`)}
	if rec := recordFields(row, "s", "2026-12-16", "2026-12-16", 5); string(rec["created_by"]) != `"u1"` {
		t.Fatalf("record created_by = %s", rec["created_by"])
	}
	// Unknown on the series: the record says null, so the server does not stamp the writer.
	if rec := recordFields(Entity{"title": json.RawMessage(`"Bins"`)}, "s", "2026-12-16", "2026-12-16", 5); string(rec["created_by"]) != "null" {
		t.Fatalf("record created_by = %s, want null", rec["created_by"])
	}
}

// The ops ApplyStrict adds do not count towards MaxOpsPerRequest: a full batch
// of creations still applies.
func TestApplyStrictStampsDoNotCountTowardsTheLimit(t *testing.T) {
	ctx := context.Background()
	s := newTestService(t)
	var ops []Op
	for i := range MaxOpsPerRequest / 2 {
		id := "t" + string(rune('a'+i%26)) + string(rune('a'+i/26))
		ops = append(ops, op(id+"1", "task", id, "created_at", "5", 100, "server"), op(id+"2", "task", id, "title", `"x"`, 100, "server"))
	}
	res, err := s.ApplyStrict(ctx, "u1", ops)
	if err != nil || res.Applied != MaxOpsPerRequest*3/2 {
		t.Fatalf("full batch = %+v, %v", res, err)
	}
	if _, err := s.ApplyStrict(ctx, "u1", append(ops, op("over", "task", "x", "title", `"x"`, 100, "server"))); !errors.Is(err, ErrInvalidOp) {
		t.Fatalf("over the limit = %v", err)
	}
}
