package webhook

import (
	"encoding/json"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// agent-note-comments D5: a comment on a note's passage carries data.note in
// place of data.task, follows the note's project, and resolving its thread is
// a comment.updated of the first comment.
func TestNoteCommentEvents(t *testing.T) {
	h := newHarness(t)
	rcv := newReceiver(t, 200)
	p, q := "P", "Q"
	inP := h.create("u1", rcv.srv.URL, []string{"comment.created", "comment.updated"}, &p)
	inQ := h.create("u1", rcv.srv.URL, []string{"comment.created"}, &q)
	h.apply("u1", setOp("note", "n1", "created_at", `1`), setOp("note", "n1", "title", `"Pitch"`),
		setOp("note", "n1", "description", `"We kindly request a meeting."`), setOp("note", "n1", "project_id", `"P"`))
	h.apply("u1",
		setOp("comment", "c1", "note_id", `"n1"`),
		setOp("comment", "c1", "author_id", `"u1"`),
		setOp("comment", "c1", "body", `"this is too formal"`),
		setOp("comment", "c1", "anchor", `"{\"quote\":\"We kindly request\",\"before\":\"\",\"after\":\" a meeting.\"}"`),
		setOp("comment", "c1", "created_at", `10`))
	if n := len(h.deliveries(inQ.ID)); n != 0 {
		t.Fatalf("comment on a note in P reached the Q webhook: %d", n)
	}
	list := h.deliveries(inP.ID)
	if len(list) != 1 || list[0].Event != "comment.created" {
		t.Fatalf("created = %+v", list)
	}
	var payload string
	if err := h.db.QueryRow(`SELECT payload FROM webhook_deliveries WHERE id = ?`, list[0].ID).Scan(&payload); err != nil {
		t.Fatal(err)
	}
	var created struct {
		Data map[string]map[string]any `json:"data"`
	}
	if err := json.Unmarshal([]byte(payload), &created); err != nil {
		t.Fatal(err)
	}
	comment, note := created.Data["comment"], created.Data["note"]
	if _, has := created.Data["task"]; has {
		t.Fatalf("a note comment carries data.task: %s", payload)
	}
	if comment["note_id"] != "n1" || comment["body"] != "this is too formal" || comment["anchor"] == nil {
		t.Fatalf("data.comment = %+v", comment)
	}
	if note["title"] != "Pitch" || note["project_id"] != "P" {
		t.Fatalf("data.note = %+v", note)
	}
	for _, f := range []string{"notes_doc", "description"} {
		if _, has := note[f]; has {
			t.Fatalf("data.note carries %s", f)
		}
	}

	h.apply("u1", setOp("comment", "c1", "resolved_at", `50`))
	list = h.deliveries(inP.ID)
	updatedID := ""
	for _, d := range list {
		if d.Event == "comment.updated" {
			updatedID = d.ID
		}
	}
	if len(list) != 2 || updatedID == "" {
		t.Fatalf("resolve = %+v", list)
	}
	if err := h.db.QueryRow(`SELECT payload FROM webhook_deliveries WHERE id = ?`, updatedID).Scan(&payload); err != nil {
		t.Fatal(err)
	}
	var updated struct {
		Changes map[string]opsync.FieldChange `json:"changes"`
	}
	if err := json.Unmarshal([]byte(payload), &updated); err != nil {
		t.Fatal(err)
	}
	if fc, ok := updated.Changes["resolved_at"]; !ok || string(fc.To) != "50" {
		t.Fatalf("changes = %+v", updated.Changes)
	}
}
