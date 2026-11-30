package importer

import (
	"context"
	"encoding/json"
	"fmt"
	"reflect"
	"strings"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Own export comments (OpenSpec change import-own-comments). The harness
// account is u1; u-bob is another member of the exporting server.
const ownCommentsExport = `{
  "format": "opentodo-export", "version": 1, "exportedAt": "2026-11-20T10:00:00Z", "userId": "u1",
  "tasks": [
    {"id": "t1", "title": "Plan trip", "priority": 4, "position": 1, "created_at": 5, "labels": []},
    {"id": "t2", "title": "Book hotel", "priority": 4, "position": 2, "created_at": 5, "labels": []}
  ],
  "comments": [
    {"id": "c-bob", "task_id": "t1", "author_id": "u-bob", "body": "Which week?", "mentions": [], "parent_id": null, "created_at": 10, "edited_at": null, "deleted_at": null,
     "reactions": {"thumbs_up": ["u-bob"]}, "my_reactions": []},
    {"id": "c1", "task_id": "t1", "author_id": "u1", "body": "Ask @Bob", "mentions": ["u-bob"], "parent_id": null, "created_at": 11, "edited_at": 12, "deleted_at": null,
     "reactions": {"thumbs_up": ["u-bob", "u1"], "heart": ["u-bob"], "eyes": ["u1"]}, "my_reactions": ["thumbs_up", "eyes"]},
    {"id": "c2", "task_id": "t1", "author_id": "u1", "body": "The second", "mentions": [], "parent_id": "c-bob", "created_at": 13, "edited_at": null, "deleted_at": null},
    {"id": "c3", "task_id": "t1", "author_id": "u1", "body": "And me", "mentions": [], "parent_id": "c1", "created_at": 14, "edited_at": null, "deleted_at": null,
     "reactions.u-bob": ["eyes"]},
    {"id": "c4", "task_id": "t2", "author_id": "u1", "body": "gone", "mentions": [], "parent_id": null, "created_at": 15, "edited_at": null, "deleted_at": 16},
    {"id": "c-orphan", "task_id": "nope", "author_id": "u1", "body": "lost", "mentions": [], "created_at": 17},
    {"id": "c-guest", "task_id": "t1", "author_id": "u1", "body": "From a guest", "mentions": [], "created_at": 18, "guest_name": "Ann", "page_id": "pg-gone"}
  ],
  "attachments": [
    {"id": "a-own", "task_id": "t1", "comment_id": "c1", "name": "Map", "url": "https://example.com/map", "mime": null, "size": null, "sha256": null, "encrypted": false, "author_id": "u1", "created_at": 20, "uploaded_at": null, "deleted_at": null},
    {"id": "a-bob", "task_id": "t1", "comment_id": "c-bob", "name": "Dates", "url": "https://example.com/dates", "mime": null, "size": null, "sha256": null, "encrypted": false, "author_id": "u-bob", "created_at": 20, "uploaded_at": null, "deleted_at": null},
    {"id": "a-other-task", "task_id": "t2", "comment_id": "c1", "name": "Wrong task", "url": "https://example.com/x", "mime": null, "size": null, "sha256": null, "encrypted": false, "author_id": "u1", "created_at": 20, "uploaded_at": null, "deleted_at": null}
  ]
}`

func TestOwnExportComments(t *testing.T) {
	h := newHarness(t)
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(ownCommentsExport), Options{})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Totals.Comments != 3 || !reflect.DeepEqual(plan.Notes, []string{"3 comments imported, 2 by other people not imported"}) {
		t.Fatalf("totals = %+v notes = %v", plan.Totals, plan.Notes)
	}
	rows := map[string]RowResult{}
	for _, r := range plan.Rows {
		rows[r.SourceID] = r
	}
	for id, want := range map[string]string{"c-bob": ReasonForeignComment, "c-guest": ReasonForeignComment} {
		if r := rows[id]; r.Outcome != OutcomeSkip || r.Reason != want {
			t.Fatalf("%s = %+v", id, r)
		}
	}
	if r := rows["c-orphan"]; r.Outcome != OutcomeError || !strings.Contains(r.Reason, "task nope") {
		t.Fatalf("orphan comment = %+v", r)
	}
	for _, id := range []string{"c1", "c2", "c3", "c4"} {
		if r := rows[id]; r.Outcome != OutcomeCreate || len(r.Warnings) != 0 || r.Title != "Comment: "+map[bool]string{true: "Book hotel", false: "Plan trip"}[id == "c4"] {
			t.Fatalf("%s = %+v", id, r)
		}
	}

	job := h.run(ownCommentsExport, Options{})
	if job.Status != StatusDone || job.Totals.Refused != 0 {
		t.Fatalf("job = %+v", job)
	}
	got := map[string]opsync.Entity{}
	for _, c := range h.list("comment", true) {
		got[c.String("id")] = c
	}
	if len(got) != 4 || got["c-bob"] != nil || got["c-guest"] != nil {
		t.Fatalf("comments = %v", got)
	}
	c1 := got["c1"]
	// Only u1's reactions come back; mentions are filtered at receipt (a personal task keeps none).
	if c1.String("author_id") != "u1" || c1.String("body") != "Ask @Bob" || string(c1["edited_at"]) != "12" || string(c1["created_at"]) != "11" ||
		string(c1["mentions"]) != "[]" || !jsonEqual(c1["reactions.u1"], json.RawMessage(`["thumbs_up","eyes"]`)) || c1["reactions.u-bob"] != nil {
		t.Fatalf("c1 = %v", c1)
	}
	// A reply to a comment that does not come back is top-level; one to an imported comment keeps its thread.
	if !opsync.IsNull(got["c2"]["parent_id"]) {
		t.Fatalf("c2 parent = %s", got["c2"]["parent_id"])
	}
	if got["c3"].String("parent_id") != "c1" || got["c3"]["reactions.u-bob"] != nil {
		t.Fatalf("c3 = %v", got["c3"])
	}
	if !got["c4"].Deleted() {
		t.Fatalf("c4 tombstone lost: %v", got["c4"])
	}
	// An attachment keeps its comment only for an own comment of the same task.
	atts := map[string]opsync.Entity{}
	for _, a := range h.list("attachment", false) {
		atts[a.String("id")] = a
	}
	if atts["a-own"].String("comment_id") != "c1" || !opsync.IsNull(atts["a-bob"]["comment_id"]) || !opsync.IsNull(atts["a-other-task"]["comment_id"]) {
		t.Fatalf("attachments = %v", atts)
	}
	if n := h.count(`SELECT COUNT(*) FROM ops WHERE entity = 'comment' AND entity_id IN ('c-bob', 'c-guest', 'c-orphan')`); n != 0 {
		t.Fatalf("%d ops for skipped comments", n)
	}

	// Undo removes the imported comments too.
	if _, err := h.svc.Undo(context.Background(), h.uid, job.ID); err != nil {
		t.Fatal(err)
	}
	if n := len(h.list("comment", false)); n != 0 {
		t.Fatalf("%d comments left after undo", n)
	}
}

func TestOwnExportCommentsReimport(t *testing.T) {
	h := newHarness(t)
	if job := h.run(ownCommentsExport, Options{}); job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	before := h.count(`SELECT COUNT(*) FROM ops WHERE entity = 'comment'`)
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(ownCommentsExport), Options{})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Totals.Comments != 0 {
		t.Fatalf("totals = %+v", plan.Totals)
	}
	for _, r := range plan.Rows {
		if r.Kind == KindComment && r.Outcome == OutcomeCreate {
			t.Fatalf("comment created again: %+v", r)
		}
		if (r.SourceID == "c1" && r.Reason != ReasonExists) || (r.SourceID == "c4" && r.Reason != ReasonDeleted) {
			t.Fatalf("%s = %+v", r.SourceID, r)
		}
	}
	if job := h.run(ownCommentsExport, Options{}); job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	if after := h.count(`SELECT COUNT(*) FROM ops WHERE entity = 'comment'`); after != before {
		t.Fatalf("comment ops %d → %d", before, after)
	}
	if n := len(h.list("comment", true)); n != 4 {
		t.Fatalf("%d comments after the second import", n)
	}
}

func TestOwnExportGuestReplies(t *testing.T) {
	h := newHarness(t)
	h.write("dev", 1, "task", "t1", map[string]any{"title": "Plan trip", "created_at": 1})
	if _, err := h.db.Exec(`INSERT INTO task_pages(id, task_id, user_id, secret_hash, rights, published_at) VALUES ('pg1', 't1', 'u1', 'h', 'reply', 1)`); err != nil {
		t.Fatal(err)
	}
	const file = `{"format": "opentodo-export", "version": 1, "userId": "u1", "tasks": [],
  "comments": [
    {"id": "g-kept", "task_id": "t1", "author_id": "u1", "body": "Sounds good", "mentions": [], "created_at": 18, "guest_name": "Ann", "page_id": "pg1"},
    {"id": "g-other", "task_id": "t1", "author_id": "u1", "body": "Me too", "mentions": [], "created_at": 19, "guest_name": "Lee", "page_id": "pg-elsewhere"}
  ]}`
	job := h.run(file, Options{})
	if job.Status != StatusDone || job.Totals.Refused != 0 {
		t.Fatalf("job = %+v", job)
	}
	list := h.list("comment", false)
	if len(list) != 1 || list[0].String("id") != "g-kept" || list[0].String("guest_name") != "Ann" || list[0].String("page_id") != "pg1" {
		t.Fatalf("comments = %v", list)
	}
	// Unpublished since: the reply the account has is reported as existing.
	if _, err := h.db.Exec(`DELETE FROM task_pages WHERE id = 'pg1'`); err != nil {
		t.Fatal(err)
	}
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(file), Options{})
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range plan.Rows {
		if r.SourceID == "g-kept" && (r.Outcome != OutcomeSkip || r.Reason != ReasonExists) {
			t.Fatalf("g-kept = %+v", r)
		}
	}
}

// Past MaxComments the rest wait for a second import; a reply whose parent is
// among them keeps its parent_id, so the thread is whole once the parent comes.
func TestOwnExportCommentCap(t *testing.T) {
	h := newHarness(t)
	var b strings.Builder
	b.WriteString(`{"format": "opentodo-export", "version": 1, "userId": "u1",
  "tasks": [{"id": "t1", "title": "Busy", "priority": 4, "position": 1, "created_at": 5, "labels": []}], "comments": [`)
	fmt.Fprintf(&b, `{"id": "r", "task_id": "t1", "author_id": "u1", "body": "reply", "mentions": [], "parent_id": "c%d", "created_at": 1}`, MaxComments)
	for i := 0; i <= MaxComments; i++ {
		fmt.Fprintf(&b, `,{"id": "c%d", "task_id": "t1", "author_id": "u1", "body": "n", "mentions": [], "created_at": %d}`, i, i)
	}
	b.WriteString(`]}`)
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(b.String()), Options{})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Totals.Comments != MaxComments || !reflect.DeepEqual(plan.Notes, []string{
		"5000 comments imported, 0 by other people not imported",
		"2 comments not imported, as an import creates at most 5,000 comments: import the file again for the rest",
	}) {
		t.Fatalf("totals = %+v notes = %v", plan.Totals, plan.Notes)
	}
	for _, r := range plan.Rows {
		if (r.SourceID == fmt.Sprintf("c%d", MaxComments) || r.SourceID == fmt.Sprintf("c%d", MaxComments-1)) && (r.Outcome != OutcomeSkip || r.Reason != ReasonCommentCap) {
			t.Fatalf("capped comment = %+v", r)
		}
	}
	found := false
	for _, c := range plan.changes {
		if c.id == "r" {
			found = true
			if opsync.StringOf(c.value("parent_id")) != fmt.Sprintf("c%d", MaxComments) {
				t.Fatalf("reply parent = %s", c.value("parent_id"))
			}
		}
	}
	if !found {
		t.Fatal("the reply is not created")
	}
}

// A viewer of a shared project writes their own comments back; mentions keep
// only the project's current members, as for any comment.
func TestOwnExportCommentsSharedProject(t *testing.T) {
	h := newHarness(t)
	for _, id := range []string{"u-owner", "u-bob", "u-gone"} {
		h.addUser(id)
	}
	h.applyAs("u-owner", "dev", 1, "project", "p-s", map[string]any{"name": "Trip", "created_at": 1})
	h.applyAs("u-owner", "dev", 2, "task", "t-s", map[string]any{"title": "Flights", "project_id": "p-s", "created_at": 2})
	ctx := context.Background()
	if _, err := h.sync.AddMember(ctx, "u-owner", "p-s", "u1", opsync.RoleViewer); err != nil {
		t.Fatal(err)
	}
	if _, err := h.sync.AddMember(ctx, "u-owner", "p-s", "u-bob", opsync.RoleEditor); err != nil {
		t.Fatal(err)
	}
	const file = `{"format": "opentodo-export", "version": 1, "userId": "u1", "tasks": [],
  "comments": [
    {"id": "cs1", "task_id": "t-s", "author_id": "u1", "body": "Ask @Bob and @Gone", "mentions": ["u-bob", "u-gone", "u-bob"], "parent_id": null, "created_at": 3},
    {"id": "cs2", "task_id": "t-s", "author_id": "u-owner", "body": "Booked", "mentions": [], "parent_id": null, "created_at": 4}
  ]}`
	plan, err := h.svc.Preview(ctx, h.uid, []byte(file), Options{})
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(plan.Notes, []string{"1 comment imported, 1 by another person not imported"}) {
		t.Fatalf("notes = %v", plan.Notes)
	}
	job := h.run(file, Options{})
	if job.Status != StatusDone || job.Totals.Refused != 0 {
		t.Fatalf("job = %+v", job)
	}
	list := h.list("comment", false)
	if len(list) != 1 || list[0].String("id") != "cs1" || string(list[0]["mentions"]) != `["u-bob"]` {
		t.Fatalf("comments = %v", list)
	}
	// The owner sees it in the project too.
	if c, err := h.sync.Get(ctx, "u-owner", "comment", "cs1"); err != nil || c == nil || c.String("author_id") != "u1" {
		t.Fatalf("owner's view = %v %v", c, err)
	}
}

// Reactions stored in another order are no update on an overwrite import.
func TestOwnExportCommentReactionsOrder(t *testing.T) {
	h := newHarness(t)
	const file = `{"format": "opentodo-export", "version": 1, "userId": "u1",
  "tasks": [{"id": "t1", "title": "Plan trip", "priority": 4, "position": 1, "created_at": 5, "labels": []}],
  "comments": [{"id": "c1", "task_id": "t1", "author_id": "u1", "body": "ok", "mentions": [], "parent_id": null, "created_at": 11, "edited_at": null, "deleted_at": null,
    "reactions": {"thumbs_up": ["u1"], "eyes": ["u1"]}, "my_reactions": ["thumbs_up", "eyes"]}]}`
	if job := h.run(file, Options{}); job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	h.write("dev", 9_000_000_000_000, "comment", "c1", map[string]any{"reactions.u1": []string{"eyes", "thumbs_up"}})
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(file), Options{Existing: "overwrite"})
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range plan.Rows {
		if r.SourceID == "c1" && (r.Outcome != OutcomeSkip || r.Reason != ReasonUnchanged) {
			t.Fatalf("c1 = %+v", r)
		}
	}
}
