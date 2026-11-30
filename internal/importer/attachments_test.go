package importer

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/blobs"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// OpenSpec change attachments, design D12: link attachments from foreign files.

func TestGenericJSONLinksBecomeAttachments(t *testing.T) {
	p, err := parseWith(t, []byte(`[{"title":"Design review","attachments":["https://example.com/a.pdf",{"name":"Mockups","url":"https://figma.example/x"},{"url":"C:\\\\local\\\\file.png"}]}]`), nil)
	if err != nil {
		t.Fatal(err)
	}
	r := p.Rows[0]
	if len(r.Links) != 2 || r.Links[1].Name != "Mockups" || r.Links[0].URL != "https://example.com/a.pdf" {
		t.Fatalf("links = %+v", r.Links)
	}
	if len(r.Warnings) != 1 || !strings.Contains(r.Warnings[0], "dropped") {
		t.Fatalf("warnings = %v", r.Warnings)
	}
}

func TestCSVAttachmentColumnAndImport(t *testing.T) {
	h := newHarness(t)
	h.fixedNow(time.Date(2026, 10, 1, 12, 0, 0, 0, time.UTC))
	data := "title,attachment\nReport,https://example.com/r.pdf;https://example.com/s.pdf\n"
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(data), Options{TimeZone: "UTC"})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Totals.Attachments != 2 {
		t.Fatalf("totals = %+v", plan.Totals)
	}
	if job := h.run(data, Options{TimeZone: "UTC"}); job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	var links []string
	for _, a := range h.list("attachment", false) {
		links = append(links, a.String("url"))
		if a.String("author_id") != h.uid {
			t.Fatalf("author = %s", a.String("author_id"))
		}
	}
	if len(links) != 2 {
		t.Fatalf("attachments = %v", links)
	}
}

func ownAttachmentExport(digest string) string {
	return `{"format":"opentodo-export","version":2,"projects":[],"labels":[],
"tasks":[{"id":"t-att","title":"With files","priority":4,"labels":[],"position":1,"created_at":1,"completed_at":null,"deleted_at":null,"due":null,"project_id":null,"parent_id":null,"description":""}],
"attachments":[
 {"id":"a-file","task_id":"t-att","comment_id":"c-gone","name":"report.txt","mime":"text/plain","size":5,"sha256":"` + digest + `","url":null,"encrypted":false,"author_id":"someone-else","created_at":2,"uploaded_at":3,"deleted_at":null},
 {"id":"a-link","task_id":"t-att","comment_id":null,"name":"Spec","mime":null,"size":null,"sha256":null,"url":"https://example.com/spec","encrypted":false,"author_id":"someone-else","created_at":2,"uploaded_at":null,"deleted_at":null}]}`
}

func TestOwnZipExportRestoresFiles(t *testing.T) {
	h := newHarness(t)
	store, err := blobs.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	h.svc.SetBlobs(store, nil)
	sum := sha256.Sum256([]byte("hello"))
	digest := hex.EncodeToString(sum[:])
	data := zipOf(t, map[string]string{"export.json": ownAttachmentExport(digest), "attachments/a-file/report.txt": "hello"})
	job := h.run(string(data), Options{TimeZone: "UTC"})
	if job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	got := map[string]opsync.Entity{}
	for _, a := range h.list("attachment", false) {
		got[a.String("id")] = a
	}
	file, link := got["a-file"], got["a-link"]
	if file == nil || link == nil {
		t.Fatalf("attachments = %v", got)
	}
	if file.String("author_id") != h.uid || string(file["comment_id"]) != "null" || opsync.IsNull(file["uploaded_at"]) {
		t.Fatalf("file = %v", file)
	}
	if !opsync.IsNull(link["uploaded_at"]) || link.String("url") != "https://example.com/spec" {
		t.Fatalf("link = %v", link)
	}
	f, _, err := store.Open("a-file")
	if err != nil {
		t.Fatal(err)
	}
	b, _ := io.ReadAll(f)
	f.Close()
	if string(b) != "hello" {
		t.Fatalf("file bytes = %q", b)
	}

	// Undo tombstones what the import created.
	if _, err := h.svc.Undo(context.Background(), h.uid, job.ID); err != nil {
		t.Fatal(err)
	}
	h.svc.Wait()
	if live := h.list("attachment", false); len(live) != 0 {
		t.Fatalf("after undo = %v", live)
	}
}

// applyAs writes one entity's fields as uid from device.
func (h *harness) applyAs(uid, device string, ts int64, entity, id string, fields map[string]any) {
	h.t.Helper()
	var ops []opsync.Op
	for f, v := range fields {
		b, _ := json.Marshal(v)
		ops = append(ops, opsync.Op{ID: fmt.Sprintf("%s-%s-%s-%d", uid, id, f, ts), Entity: entity, EntityID: id, Field: f, Value: b, TS: ts, Device: device})
	}
	res, err := h.sync.Apply(context.Background(), uid, ops)
	if err != nil || len(res.Rejected) > 0 {
		h.t.Fatalf("apply as %s: %+v %v", uid, res.Rejected, err)
	}
}

// An export ZIP naming another account's attachment id must not link the file
// stored under that id (security audit M2): before, blobs.ErrExists counted as
// stored, the row was marked uploaded and its content route served the other
// account's bytes.
func TestOwnZipExportCannotAdoptAnotherAccountsFile(t *testing.T) {
	h := newHarness(t)
	store, err := blobs.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	h.svc.SetBlobs(store, nil)
	secret := []byte("secret")
	sum := sha256.Sum256(secret)
	secretDigest := hex.EncodeToString(sum[:])

	// The victim's private task with an uploaded file "a-file".
	h.addUser("victim")
	h.applyAs("victim", "victim-phone", 1, "task", "t-victim", map[string]any{"title": "Private", "priority": 4, "created_at": 1})
	h.applyAs("victim", "victim-phone", 2, "attachment", "a-file", map[string]any{"task_id": "t-victim", "author_id": "victim", "name": "secret.txt",
		"mime": "text/plain", "size": len(secret), "sha256": secretDigest, "encrypted": false, "created_at": 2, "uploaded_at": nil})
	if err := store.Write("a-file", bytes.NewReader(secret), blobs.Spec{Size: int64(len(secret)), SHA256: secretDigest}); err != nil {
		t.Fatal(err)
	}
	h.applyAs("victim", opsync.ServerDevice, 3, "attachment", "a-file", map[string]any{"uploaded_at": 3})

	// u1 imports an "own" export naming that id, with any bytes, and then with the
	// victim's size and digest (as if they were known).
	for _, file := range []string{"hello", "secret"} {
		sum := sha256.Sum256([]byte(file))
		data := zipOf(t, map[string]string{"export.json": ownAttachmentExport(hex.EncodeToString(sum[:])), "attachments/a-file/report.txt": file})
		job := h.run(string(data), Options{TimeZone: "UTC"})
		if job.Status != StatusDone || len(job.Errors) != 1 || !strings.Contains(job.Errors[0].Reason, "another file with this id") {
			t.Fatalf("%s: job = %+v", file, job)
		}
		if a, err := h.sync.Get(context.Background(), h.uid, "attachment", "a-file"); err != nil || a != nil {
			t.Fatalf("%s: the importer sees attachment a-file: %v %v", file, a, err)
		}
	}
	if ok, err := store.Matches("a-file", blobs.Spec{Size: int64(len(secret)), SHA256: secretDigest}); !ok || err != nil {
		t.Fatalf("the victim's file changed: %v %v", ok, err)
	}
}

// ownStoredFile accepts only the importing account's own uploaded attachment
// with the same bytes as the file stored under its id.
func TestOwnStoredFile(t *testing.T) {
	h := newHarness(t)
	store, err := blobs.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	h.svc.SetBlobs(store, nil)
	sum := sha256.Sum256([]byte("hello"))
	hello := blobs.Spec{Size: 5, SHA256: hex.EncodeToString(sum[:])}
	data := zipOf(t, map[string]string{"export.json": ownAttachmentExport(hello.SHA256), "attachments/a-file/report.txt": "hello"})
	if job := h.run(string(data), Options{TimeZone: "UTC"}); job.Status != StatusDone || len(job.Errors) != 0 {
		t.Fatalf("job = %+v", job)
	}
	h.addUser("u2")
	other := sha256.Sum256([]byte("world"))
	for _, c := range []struct {
		uid  string
		want blobs.Spec
		ok   bool
	}{
		{h.uid, hello, true},
		{h.uid, blobs.Spec{Size: 5, SHA256: hex.EncodeToString(other[:])}, false}, // not the row's digest
		{"u2", hello, false}, // a row u2 cannot see
	} {
		if ok, err := h.svc.ownStoredFile(context.Background(), c.uid, "a-file", c.want); ok != c.ok || err != nil {
			t.Errorf("%s %s: %v %v, want %v", c.uid, c.want.SHA256[:8], ok, err, c.ok)
		}
	}
	// The row and the metadata agree, but the stored bytes do not.
	if err := store.Remove("a-file"); err != nil {
		t.Fatal(err)
	}
	if err := store.Write("a-file", strings.NewReader("world"), blobs.Spec{Size: 5, SHA256: hex.EncodeToString(other[:])}); err != nil {
		t.Fatal(err)
	}
	if ok, err := h.svc.ownStoredFile(context.Background(), h.uid, "a-file", hello); ok || err != nil {
		t.Errorf("different stored bytes: %v %v", ok, err)
	}
}

func TestOwnJSONExportSkipsFiles(t *testing.T) {
	h := newHarness(t)
	data := ownAttachmentExport(strings.Repeat("0", 64))
	plan, err := h.svc.Preview(context.Background(), h.uid, []byte(data), Options{TimeZone: "UTC"})
	if err != nil {
		t.Fatal(err)
	}
	if len(plan.Notes) == 0 || !strings.Contains(strings.Join(plan.Notes, " "), "ZIP export") {
		t.Fatalf("notes = %v", plan.Notes)
	}
	if job := h.run(data, Options{TimeZone: "UTC"}); job.Status != StatusDone {
		t.Fatalf("job = %+v", job)
	}
	live := h.list("attachment", false)
	if len(live) != 1 || live[0].String("id") != "a-link" {
		t.Fatalf("attachments = %v", live)
	}
}

func TestOwnZipExportRespectsTotal(t *testing.T) {
	h := newHarness(t)
	store, err := blobs.New(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	h.svc.SetBlobs(store, func(context.Context, string) (int64, int64, error) { return 1 << 20, 3, nil })
	sum := sha256.Sum256([]byte("hello"))
	data := zipOf(t, map[string]string{"export.json": ownAttachmentExport(hex.EncodeToString(sum[:])), "attachments/a-file/report.txt": "hello"})
	job := h.run(string(data), Options{TimeZone: "UTC"})
	if job.Status != StatusDone || len(job.Errors) != 1 || !strings.Contains(job.Errors[0].Reason, "total") {
		t.Fatalf("job = %+v", job)
	}
	if live := h.list("attachment", false); len(live) != 1 || live[0].String("id") != "a-link" {
		t.Fatalf("attachments = %v", live)
	}
	if store.Exists("a-file") {
		t.Fatal("refused file was stored")
	}
}
