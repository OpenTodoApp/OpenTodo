package importer

import (
	"context"
	"testing"
)

// people 2.2: an own export's people and links come back with their ids and
// tombstones, a person without a name is refused, and undo takes them back.
func TestPeopleRoundTrip(t *testing.T) {
	h := newHarness(t)
	file := `{"format":"opentodo-export","version":1,"userId":"exporter",
		"people":[{"id":"p1","name":"Marco","ways":[{"kind":"phone","label":"","value":"+49 30 5550 142"}],"pinned":true,"dates":[{"kind":"birthday","label":"","date":"--01-05"}],"circle_ids":["c1"],"lives_in":"Lisbon","details":[{"label":"Coffee","value":"Flat white"}],"heard_on":"2025-12-20","position":1,"created_at":1,"deleted_at":null},
			{"id":"p2","name":"Ines","position":2,"created_at":1,"deleted_at":1761638400000},
			{"id":"p3","name":"","position":3,"created_at":1,"deleted_at":null}],
		"person_links":[{"id":"l1","person_id":"p1","task_id":"t1","role":"talk","created_at":1,"deleted_at":null}],
		"circles":[{"id":"c1","name":"Family","every":7,"position":1,"created_at":1,"deleted_at":null}],
		"person_ties":[{"id":"t1","person_id":"p1","other_id":"p2","kind":"sibling","created_at":1,"deleted_at":null}],
		"person_touches":[{"id":"h1","person_id":"p1","on":"2025-12-20","how":"call","what":"The move is on","created_at":1,"deleted_at":null},
			{"id":"h2","person_id":"p1","on":null,"how":"","what":"","created_at":0,"deleted_at":5}]}`
	job := h.run(file, Options{})
	if job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	ctx := context.Background()
	p1, err := h.sync.Get(ctx, h.uid, "person", "p1")
	if err != nil || p1 == nil || p1.String("name") != "Marco" || string(p1["pinned"]) != "true" || len(p1["ways"]) < 10 {
		t.Fatalf("p1 = %v, %v", p1, err)
	}
	if p2, _ := h.sync.Get(ctx, h.uid, "person", "p2"); p2 == nil || !p2.Deleted() {
		t.Fatalf("p2 tombstone = %v", p2)
	}
	if p3, _ := h.sync.Get(ctx, h.uid, "person", "p3"); p3 != nil {
		t.Fatalf("nameless person imported: %v", p3)
	}
	if l1, _ := h.sync.Get(ctx, h.uid, "person_link", "l1"); l1 == nil || l1.String("role") != "talk" || l1.String("person_id") != "p1" {
		t.Fatalf("l1 = %v", l1)
	}
	if c1, _ := h.sync.Get(ctx, h.uid, "circle", "c1"); c1 == nil || c1.String("name") != "Family" || c1.Number("every") != 7 {
		t.Fatalf("c1 = %v", c1)
	}
	if p1, _ := h.sync.Get(ctx, h.uid, "person", "p1"); string(p1["circle_ids"]) != `["c1"]` || p1.String("heard_on") != "2025-12-20" {
		t.Fatalf("p1 = %v", p1)
	}
	if t1, _ := h.sync.Get(ctx, h.uid, "person_tie", "t1"); t1 == nil || t1.String("kind") != "sibling" || t1.String("other_id") != "p2" {
		t.Fatalf("t1 = %v", t1)
	}
	if h1, _ := h.sync.Get(ctx, h.uid, "person_touch", "h1"); h1 == nil || h1.String("on") != "2025-12-20" || h1.String("how") != "call" || h1.String("what") != "The move is on" {
		t.Fatalf("h1 = %v", h1)
	}
	if h2, _ := h.sync.Get(ctx, h.uid, "person_touch", "h2"); h2 == nil || !h2.Deleted() {
		t.Fatalf("h2 tombstone = %v", h2)
	}
	if _, err := h.svc.Undo(ctx, h.uid, job.ID); err != nil {
		t.Fatal(err)
	}
	if p1, _ := h.sync.Get(ctx, h.uid, "person", "p1"); p1 == nil || !p1.Deleted() {
		t.Fatalf("p1 after undo = %v", p1)
	}
	if h1, _ := h.sync.Get(ctx, h.uid, "person_touch", "h1"); h1 == nil || !h1.Deleted() {
		t.Fatalf("h1 after undo = %v", h1)
	}
}
