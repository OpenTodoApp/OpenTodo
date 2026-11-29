package importer

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Own exports imported with the content written on the device (OpenSpec change
// encrypted-reimport). The device strips the content before upload
// (web/src/lib/importContent.ts); these tests check the server's side: even a
// file that still holds plaintext leaves none in the account's ops, titles,
// errors or job record.

// readableAs is the readable fixture with a harness signed in as its exporting
// account, so its own comment is imported too.
func readableAs(t *testing.T) (*harness, []byte, map[string]any) {
	t.Helper()
	raw, err := os.ReadFile(readableDir + "export.json")
	if err != nil {
		t.Fatal(err)
	}
	var doc map[string]any
	if err := json.Unmarshal(raw, &doc); err != nil {
		t.Fatal(err)
	}
	h := newHarness(t)
	h.uid = doc["userId"].(string)
	h.addUser(h.uid)
	return h, raw, doc
}

// contentTexts lists every plaintext content value of an export document, as
// it would appear inside a JSON value (escaped, without quotes).
func contentTexts(doc map[string]any) []string {
	kinds := map[string]string{"projects": KindProject, "tasks": KindTask, "labels": KindLabel, "sections": KindSection, "fields": KindField,
		"notes": KindNote, "comments": KindComment, "views": KindView, "rules": KindRule, "attachments": KindAttachment, "places": KindPlace,
		"time_entries": KindTimeEntry, "objectives": KindObjective, "memory": KindMemory, "review": KindReview, "user_prefs": KindUserPrefs}
	var out []string
	add := func(s string) {
		if s != "" && !e2ee.IsEnvelope(s) {
			b, _ := json.Marshal(s)
			out = append(out, strings.Trim(string(b), `"`))
		}
	}
	for key, kind := range kinds {
		list, _ := doc[key].([]any)
		for _, r := range list {
			row, _ := r.(map[string]any)
			for k, v := range row {
				switch {
				case k == "fields" && kind == KindTask:
					for _, x := range v.(map[string]any) {
						if s, ok := x.(string); ok {
							add(s)
						}
					}
				case k == "appends":
					for _, a := range v.([]any) {
						add(a.(map[string]any)["text"].(string))
					}
				case e2ee.IsContentField(kind, k):
					if s, ok := v.(string); ok {
						add(s)
					}
				}
			}
		}
	}
	return out
}

func TestDeviceContentStoresNoPlaintext(t *testing.T) {
	h, raw, doc := readableAs(t)
	texts := contentTexts(doc)
	if len(texts) < 8 {
		t.Fatalf("fixture holds only %d texts", len(texts))
	}
	plan, err := h.svc.Preview(context.Background(), h.uid, raw, Options{Content: ContentDevice})
	if err != nil {
		t.Fatal(err)
	}
	for _, r := range plan.Rows {
		if r.Title != "" {
			t.Errorf("preview row %s has title %q", r.SourceID, r.Title)
		}
		if r.Kind == KindRule && (r.Outcome != OutcomeSkip || r.Reason != ReasonDeviceRoutine) {
			t.Errorf("routine row %+v", r)
		}
	}
	job := h.run(string(raw), Options{Content: ContentDevice})
	if job.Status != StatusDone || job.Options.Content != ContentDevice {
		t.Fatalf("job %+v", job)
	}
	rows, err := h.db.Query(`SELECT entity, field, value FROM ops`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	n := 0
	for rows.Next() {
		var entity, field, value string
		if err := rows.Scan(&entity, &field, &value); err != nil {
			t.Fatal(err)
		}
		n++
		for _, s := range texts {
			if strings.Contains(value, s) {
				t.Errorf("op %s.%s carries the file's text %q", entity, field, s)
			}
		}
	}
	if n == 0 {
		t.Fatal("no ops written")
	}
	var record string
	if err := h.db.QueryRow(`SELECT options_json || totals_json || errors_json FROM import_jobs WHERE id = ?`, job.ID).Scan(&record); err != nil {
		t.Fatal(err)
	}
	for _, s := range texts {
		if strings.Contains(record, s) {
			t.Errorf("job record carries %q", s)
		}
	}
	if len(h.list(KindRule, true)) != 0 {
		t.Error("a routine was imported")
	}
	if got := len(h.list(KindTask, true)); got != 7 {
		t.Errorf("%d tasks, want 7", got)
	}
	// The structure arrived: projects, sections and labels keep their links.
	task := byID(h.list(KindTask, false))["507cacc3-af8f-4efd-ba15-62cdb90a1626"]
	if str(task, "project_id") != "2d0e1176-7a5f-49ae-8e4b-690b35b92f2c" || str(task, "title") != "" {
		t.Errorf("task %v", task)
	}
	items, err := h.svc.Items(context.Background(), h.uid, job.ID)
	if err != nil {
		t.Fatal(err)
	}
	if len(items) != job.Totals.Written || len(items) == 0 {
		t.Fatalf("%d items, %d written", len(items), job.Totals.Written)
	}
	for _, it := range items {
		if it.EntityID != it.SourceID || it.Action != "created" {
			t.Errorf("item %+v", it)
		}
	}
}

func byID(list []opsync.Entity) map[string]opsync.Entity {
	out := map[string]opsync.Entity{}
	for _, e := range list {
		out[str(e, "id")] = e
	}
	return out
}

func TestDeviceContentKeepsEnvelopesAndNumbers(t *testing.T) {
	h := newHarness(t)
	env := "enc:v1:" + strings.Repeat("A", 40)
	file := `{"format":"opentodo-export","version":1,
	"tasks":[{"id":"t1","title":"` + env + `","description":"secret note","priority":2,"fields":{"f1":3,"f2":"secret value"},"origin":{"app":"mail","title":"secret mail"}}],
	"comments":[{"id":"c1","task_id":"t1","author_id":"u1","body":"hi","guest_name":"Guest","page_id":"p1"}],
	"attachments":[{"id":"a1","task_id":"t1","author_id":"u1","name":"x","url":"https://example.com/secret"}]}`
	job := h.run(file, Options{Content: ContentDevice})
	if job.Status != StatusDone {
		t.Fatalf("job %+v", job)
	}
	task := byID(h.list(KindTask, false))["t1"]
	if str(task, "title") != env || string(task["fields.f1"]) != "3" || task["fields.f2"] != nil || str(task, "description") != "" || string(task["priority"]) != "2" {
		t.Errorf("task %v", task)
	}
	if o := task["origin"]; o != nil && string(o) != "null" {
		t.Errorf("origin %s", o)
	}
	if h.count(`SELECT COUNT(*) FROM ops WHERE value LIKE '%secret%'`) != 0 {
		t.Error("plaintext stored")
	}
	if len(h.list(KindComment, true)) != 0 || len(h.list(KindAttachment, true)) != 0 {
		t.Error("guest reply or attachment imported")
	}
}

func TestDeviceContentNeedsOwnFormat(t *testing.T) {
	h := newHarness(t)
	_, err := h.svc.Start(context.Background(), h.uid, []byte("title\nSecret\n"), Options{Content: ContentDevice})
	var oe *OptionError
	if !errors.As(err, &oe) {
		t.Fatalf("err %v, want an option error", err)
	}
	if h.count(`SELECT COUNT(*) FROM import_jobs`) != 0 {
		t.Error("a job was created")
	}
	if err := (&Options{Content: "elsewhere"}).Normalize(); err == nil {
		t.Error("unknown content accepted")
	}
}

func TestDeviceContentOverwriteReportsUnchangedAsUpdated(t *testing.T) {
	h := newHarness(t)
	h.write("web", 1000, "task", "t1", map[string]any{"title": "enc:v1:" + strings.Repeat("B", 40), "priority": 4})
	file := `{"format":"opentodo-export","version":1,"tasks":[{"id":"t1","title":"Changed","priority":4}]}`
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(file), Options{Existing: "overwrite"})
	if err != nil || plan.Rows[0].Outcome != OutcomeUpdate {
		t.Fatalf("server content: %+v %v", plan.Rows, err)
	}
	job := h.run(`{"format":"opentodo-export","version":1,"tasks":[{"id":"t1","priority":4}]}`, Options{Existing: "overwrite", Content: ContentDevice})
	items, err := h.svc.Items(context.Background(), h.uid, job.ID)
	if err != nil || len(items) != 1 || items[0].Action != "updated" {
		t.Fatalf("items %+v %v", items, err)
	}
	// Undo leaves an updated item alone, as for every import.
	if _, err := h.svc.Undo(context.Background(), h.uid, job.ID); err != nil {
		t.Fatal(err)
	}
	if byID(h.list(KindTask, false))["t1"] == nil {
		t.Error("undo removed an updated task")
	}
}

func TestDeviceContentUndoRemovesDeviceWrites(t *testing.T) {
	h := newHarness(t)
	job := h.run(`{"format":"opentodo-export","version":1,"tasks":[{"id":"t1","priority":1}]}`, Options{Content: ContentDevice})
	// The device's content phase: a sealed title, written like any edit.
	h.write("web", h.svc.opTS()+1, "task", "t1", map[string]any{"title": "enc:v1:" + strings.Repeat("C", 40)})
	if _, err := h.svc.Undo(context.Background(), h.uid, job.ID); err != nil {
		t.Fatal(err)
	}
	task := byID(h.list(KindTask, true))["t1"]
	if task == nil || string(task["deleted_at"]) == "null" || task["deleted_at"] == nil {
		t.Fatalf("task after undo %v", task)
	}
}

func TestItemsOfAnotherAccount(t *testing.T) {
	h := newHarness(t)
	job := h.run(`{"format":"opentodo-export","version":1,"tasks":[{"id":"t1","title":"x"}]}`, Options{})
	h.addUser("u2")
	if _, err := h.svc.Items(context.Background(), "u2", job.ID); !errors.Is(err, ErrNotFound) {
		t.Fatalf("err %v, want not found", err)
	}
}

// The structure the web app uploads for the readable fixture
// (web/src/lib/importContent.test.ts writes structure.json with
// UPDATE_READABLE_FIXTURE=1) imports as a device-content job and holds none of
// the fixture's text.
func TestDeviceContentStructureFixture(t *testing.T) {
	h, _, doc := readableAs(t)
	structure, err := os.ReadFile(readableDir + "structure.json")
	if err != nil {
		t.Fatal(err)
	}
	for _, s := range contentTexts(doc) {
		if strings.Contains(string(structure), s) {
			t.Errorf("the upload holds %q", s)
		}
	}
	job := h.run(string(structure), Options{Content: ContentDevice})
	if job.Status != StatusDone {
		t.Fatalf("job %+v", job)
	}
	// The fixture's workspace field has a null project_id, which a plain import refuses too.
	for _, e := range job.Errors {
		if !strings.HasPrefix(e.Reason, "field.") {
			t.Errorf("error %+v", e)
		}
	}
	if got := len(h.list(KindTask, true)); got != 7 {
		t.Errorf("%d tasks, want 7", got)
	}
	if got := len(h.list(KindComment, false)); got != 1 {
		t.Errorf("%d comments, want 1", got)
	}
}
