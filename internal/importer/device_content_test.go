package importer

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"slices"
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
		"time_entries": KindTimeEntry, "objectives": KindObjective, "memory": KindMemory, "people": KindPerson, "person_links": KindPersonLink, "circles": KindCircle, "person_ties": KindPersonTie, "person_touches": KindPersonTouch, "review": KindReview, "user_prefs": KindUserPrefs}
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

// plainContentOps lists the stored ops of content fields whose value is
// anything but null, "" or an envelope (a custom field's number or checkbox
// aside): plaintext content the server kept.
func plainContentOps(t *testing.T, h *harness) []string {
	t.Helper()
	rows, err := h.db.Query(`SELECT entity, field, value FROM ops`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var entity, field, value string
		if err := rows.Scan(&entity, &field, &value); err != nil {
			t.Fatal(err)
		}
		if e2ee.IsContentField(entity, field) && isContent(field, json.RawMessage(value)) {
			out = append(out, entity+"."+field+" = "+value)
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
	// The fixture has coordinates made only of numbers (a place's geo, a task's location).
	if !strings.Contains(string(raw), `"geo": {`) || !strings.Contains(string(raw), `"location": {`) {
		t.Fatal("the fixture lost its geo or location")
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
	if h.count(`SELECT COUNT(*) FROM ops`) == 0 {
		t.Fatal("no ops written")
	}
	for _, op := range plainContentOps(t, h) {
		t.Errorf("stored plaintext content: %s", op)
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
	if got := len(h.list(KindPlace, true)); got != 1 {
		t.Errorf("%d places, want 1", got)
	}
	// The structure arrived: projects, sections and labels keep their links.
	task := byID(h.list(KindTask, false))["507cacc3-af8f-4efd-ba15-62cdb90a1626"]
	if task.String("project_id") != "2d0e1176-7a5f-49ae-8e4b-690b35b92f2c" || task.String("title") != "" {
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

// Every content field of the op schema, in every shape a file can give it,
// is dropped before planning; null, "" and envelopes stay, and so do a
// custom field's numbers and checkboxes.
func TestDeviceContentEverySchemaField(t *testing.T) {
	env := `"enc:v1:` + strings.Repeat("D", 40) + `"`
	content := []string{`"plain"`, `{"lat":45.46,"lon":9.19}`, `{"kind":"url"}`, `5`, `true`, `["a"]`, `[]`, `{}`, `[1,2]`}
	kept := []string{`null`, `""`, env}
	fields := e2ee.AllContentFields()
	if len(fields) < 10 {
		t.Fatalf("only %d kinds with content", len(fields))
	}
	n := 0
	for kind, list := range fields {
		for _, f := range list {
			name := f
			if strings.HasSuffix(f, ".") {
				name = f + "x1"
			}
			for _, v := range append(append([]string{}, content...), kept...) {
				parsed := &Parsed{Format: "opentodo", Rows: []Row{{Kind: kind, SourceID: "r1", Title: "Secret", Entity: map[string]json.RawMessage{"id": json.RawMessage(`"r1"`), name: json.RawMessage(v)}}}}
				deviceContent(parsed)
				_, stays := parsed.Rows[0].Entity[name]
				number := v == `5` || v == `true`
				_, isValue := opsync.FieldValueID(name)
				want := slices.Contains(kept, v) || (isValue && number)
				if stays != want {
					t.Errorf("%s.%s = %s: kept %v, want %v", kind, name, v, stays, want)
				}
				if parsed.Rows[0].Title != "" {
					t.Errorf("%s: title kept", kind)
				}
				n++
			}
		}
	}
	t.Logf("%d cases", n)
	// The schema's every content field is in that list.
	for kind, schema := range opsync.Schema {
		for f, spec := range schema {
			if spec.Content && !e2ee.IsContentField(kind, f) {
				t.Errorf("%s.%s is content in the schema but not for e2ee", kind, f)
			}
		}
	}
}

func byID(list []opsync.Entity) map[string]opsync.Entity {
	out := map[string]opsync.Entity{}
	for _, e := range list {
		out[e.String("id")] = e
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
	if task.String("title") != env || string(task["fields.f1"]) != "3" || task["fields.f2"] != nil || task.String("description") != "" || string(task["priority"]) != "2" {
		t.Errorf("task %v", task)
	}
	if o := task["origin"]; o != nil && string(o) != "null" {
		t.Errorf("origin %s", o)
	}
	for _, op := range plainContentOps(t, h) {
		t.Errorf("stored plaintext content: %s", op)
	}
	if len(h.list(KindComment, true)) != 0 || len(h.list(KindAttachment, true)) != 0 {
		t.Error("guest reply or attachment imported")
	}
}

func TestDeviceContentNeedsOwnFormat(t *testing.T) {
	h := newHarness(t)
	_, err := h.svc.Start(context.Background(), h.uid, []byte("title\nSecret\n"), Options{Content: ContentDevice})
	if _, ok := errors.AsType[*OptionError](err); !ok {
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

// The device finds its job by the token it chose (encrypted-reimport D5).
func TestClientTokenStoredWithJob(t *testing.T) {
	h := newHarness(t)
	job := h.run(`{"format":"opentodo-export","version":1,"tasks":[{"id":"t1","priority":1}]}`, Options{Content: ContentDevice, ClientToken: "tok_123-A"})
	jobs, err := h.svc.Jobs(context.Background(), h.uid)
	if err != nil || len(jobs) != 1 || jobs[0].Options.ClientToken != "tok_123-A" || job.Options.ClientToken != "tok_123-A" {
		t.Fatalf("jobs %+v %v", jobs, err)
	}
	for _, bad := range []string{"has space", strings.Repeat("a", 65), "é"} {
		if err := (&Options{ClientToken: bad}).Normalize(); err == nil {
			t.Errorf("token %q accepted", bad)
		}
	}
}
