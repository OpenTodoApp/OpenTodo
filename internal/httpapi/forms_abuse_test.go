package httpapi

import (
	"bytes"
	"encoding/json"
	"io"
	"maps"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/importer"
	"github.com/OpenTodoApp/opentodo/internal/mail"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The second security review of request forms (OpenSpec change desk-forms,
// design D5, D8): strangers can't silence the team's request mail, a few
// addresses can't fill a desk's confirmations, files are read only once the
// text parts passed, file names can't hide their type, and an import mails
// nobody.

// TestStrangersCannotStarveTeamReplies: confirmations strangers cause count in
// their own windows, so the team's public reply is still mailed after they
// used up the desk owner's visitor window.
func TestStrangersCannotStarveTeamReplies(t *testing.T) {
	d, srv := mailDesk(t)
	task, _ := d.submitRequestMailed(t, srv) // two messages to mara
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	sent := 0
	for i := range mail.RequestOwnerLimit + 5 {
		d.anon = newClientAt(d.alice, "10.66.0."+strconv.Itoa(i+1))
		if status, _ := d.submit(d.visitor(stamp, map[string]string{"email": "x" + strconv.Itoa(i) + "@attacker.example"})); status == 202 {
			sent++
		}
	}
	if sent+2 < mail.RequestOwnerLimit {
		t.Fatalf("strangers caused only %d confirmations: the test no longer fills the owner's window", sent)
	}
	before := len(messagesTo(t, srv, "mara@example.ch"))
	resp, out := d.bob.do("POST", "/api/v1/tasks/"+task+"/comments", map[string]any{"body": "Fixed, please retry", "visibility": "public"})
	d.bob.mustStatus(resp, 201, out)
	d.alice.server.requestMails.Wait()
	if after := len(messagesTo(t, srv, "mara@example.ch")); after != before+1 {
		t.Fatalf("the team's public reply was not mailed (%d → %d): strangers used up its window", before, after)
	}
}

// TestTeamMailOverALimitIsAudited: a team message a limit refuses is not
// dropped silently: outgoing email records email.failed with rate_limited.
func TestTeamMailOverALimitIsAudited(t *testing.T) {
	d, srv := mailDesk(t)
	task, _ := d.submitRequestMailed(t, srv)
	for i := range mail.PerRecipientLimit + 1 {
		resp, out := d.bob.do("POST", "/api/v1/tasks/"+task+"/comments", map[string]any{"body": "Reply " + strconv.Itoa(i), "visibility": "public"})
		d.bob.mustStatus(resp, 201, out)
		d.alice.server.requestMails.Wait()
	}
	var n int
	if err := d.alice.db.QueryRow(`SELECT COUNT(*) FROM audit_events WHERE name = 'email.failed'
		AND details LIKE '%request_reply%' AND details LIKE '%rate_limited%'`).Scan(&n); err != nil {
		t.Fatal(err)
	}
	if n != 1 {
		t.Fatalf("refused team messages audited: %d", n)
	}
}

// TestConfirmationsPerAddress: one client address causes at most
// formConfirmsPerIP confirmations an hour, across all forms.
func TestConfirmationsPerAddress(t *testing.T) {
	d, srv := mailDesk(t)
	d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", true))
	first := d.token
	// A second form of the same desk, with its own link.
	d.syncOps(d.alice,
		deskOp("form", "form-2", "project_id", d.project), deskOp("form", "form-2", "name", "Other"),
		deskOp("form", "form-2", "fields", []map[string]any{{"key": "subject", "target": "title", "label": "What?", "required": true}}),
		deskOp("form", "form-2", "confirm_email", true), deskOp("form", "form-2", "created_at", 1))
	resp, out := d.alice.do("POST", "/api/v1/forms/form-2/link", nil)
	d.alice.mustStatus(resp, 201, out)
	_, second, _ := strings.Cut(out["link"].(string), "/f/")
	d.anon = newClientAt(d.alice, "10.67.0.1")
	statuses := []int{}
	for i := range formConfirmsPerIP + 1 {
		d.token = first
		if i%2 == 1 {
			d.token = second
		}
		_, stamp := d.load()
		d.alice.now.Advance(5 * time.Second)
		status, _ := d.submit(d.visitor(stamp, map[string]string{"email": "v" + strconv.Itoa(i) + "@example.com"}))
		statuses = append(statuses, status)
	}
	if statuses[formConfirmsPerIP] != 429 || len(srv.Messages()) != formConfirmsPerIP {
		t.Fatalf("statuses %v, sent %d", statuses, len(srv.Messages()))
	}
	// Another address still gets its confirmation.
	d.anon = newClientAt(d.alice, "10.67.0.2")
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	if status, out := d.submit(d.visitor(stamp, map[string]string{"email": "w@example.com"})); status != 202 {
		t.Fatalf("another address = %d %v", status, out)
	}
}

// countingReader counts the bytes the server read of a request body.
type countingReader struct {
	r io.Reader
	n int
}

func (c *countingReader) Read(p []byte) (int, error) {
	n, err := c.r.Read(p)
	c.n += n
	return n, err
}

// submitOrdered posts the visitor's values first, then one file of size
// bytes, straight to the handler, and returns the status and how much of the
// body the server read.
func (d *deskEnv) submitOrdered(values map[string]string, size int) (int, string, int) {
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	for _, k := range []string{"name", "email", "stamp", "website", "subject", "details", "urgency"} {
		if v, ok := values[k]; ok {
			_ = mw.WriteField(k, v)
		}
	}
	fw, _ := mw.CreateFormFile("attachments", "photo.png")
	_, _ = fw.Write(pngBytes)
	_, _ = fw.Write(make([]byte, size))
	_ = mw.Close()
	body := &countingReader{r: &buf}
	req := httptest.NewRequest("POST", "/api/v1/forms/"+d.token+"/submit", body)
	req.Header.Set("Content-Type", mw.FormDataContentType())
	rec := httptest.NewRecorder()
	d.alice.handler.ServeHTTP(rec, req)
	d.alice.server.requestMails.Wait()
	return rec.Code, rec.Body.String(), body.n
}

// TestFormFilesReadAfterTheTextParts: a submission's files are not read
// while its stamp is stale or missing, its hidden field filled or the form's
// daily cap full, and only a few submissions stream files at once.
func TestFormFilesReadAfterTheTextParts(t *testing.T) {
	d := newDeskEnv(t)
	d.syncOps(d.alice, deskOp("form", d.form, "attachments", true))
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	const size = 4 << 20
	visitor := func(extra map[string]string) map[string]string {
		v := map[string]string{"name": "Mara Keller", "email": "mara@example.ch", "stamp": stamp, "subject": "Printer shows error E04"}
		maps.Copy(v, extra)
		return v
	}
	for name, c := range map[string]struct {
		extra  map[string]string
		status int
	}{
		"stale stamp":   {map[string]string{"stamp": "1.bad"}, 400},
		"missing stamp": {map[string]string{"stamp": ""}, 400},
		"honeypot":      {map[string]string{"website": "x"}, 201},
	} {
		status, body, read := d.submitOrdered(visitor(c.extra), size)
		if status != c.status || read > size/2 {
			t.Fatalf("%s: %d %s, read %d bytes of the file", name, status, body, read)
		}
	}
	if len(d.requests()) != 0 {
		t.Fatal("a bot made a request")
	}
	// A busy server refuses more files at once.
	for range formUploads {
		d.alice.server.forms.uploads <- struct{}{}
	}
	status, body, read := d.submitOrdered(visitor(nil), size)
	if status != http.StatusTooManyRequests || read > size/2 {
		t.Fatalf("busy: %d %s, read %d", status, body, read)
	}
	for range formUploads {
		<-d.alice.server.forms.uploads
	}
	if status, body, _ := d.submitOrdered(visitor(nil), 1024); status != 201 {
		t.Fatalf("ordinary = %d %s", status, body)
	}
}

// TestFormFileNameStripsFormatCharacters: a stored file name keeps no
// control, format or bidirectional characters that could disguise its type.
func TestFormFileNameStripsFormatCharacters(t *testing.T) {
	for raw, want := range map[string]string{
		"invoice\u202Efdp.png":            "invoicefdp.png",
		"a\u2066b\u2069c\u200E\u200F.png": "abc.png",
		"x\u202A\u202B\u202C\u202D.png":   "x.png",
		"zero\u200Bwidth\uFEFF.png":       "zerowidth.png",
		"tab\tand\u0085.png":              "taband.png",
		"\u061Carabic.png":                "arabic.png",
	} {
		if got := formFileName(raw, ".png"); got != want {
			t.Errorf("formFileName(%q) = %q, want %q", raw, got, want)
		}
	}
}

// TestImportedRequestHistoryMailsNobody: an import replaying a public comment
// or a resolution onto an existing request mails nothing; a requester it
// repoints still revokes the page.
func TestImportedRequestHistoryMailsNobody(t *testing.T) {
	changes := func(origin string) []opsync.Change {
		return []opsync.Change{
			{UserID: "u", Entity: "comment", EntityID: "c1", Origin: origin, Fields: map[string]opsync.FieldChange{
				"visibility": {From: json.RawMessage(`null`), To: json.RawMessage(`"public"`)}, "task_id": {To: json.RawMessage(`"t1"`)}}},
			{UserID: "u", Entity: "task", EntityID: "t1", Origin: origin, Fields: map[string]opsync.FieldChange{
				"request_status": {From: json.RawMessage(`"open"`), To: json.RawMessage(`"resolved"`)}}},
		}
	}
	if jobs := requestMailJobs(changes("dev-1")); len(jobs) != 2 {
		t.Fatalf("a device's changes = %v", jobs)
	}
	if jobs := requestMailJobs(changes(importer.Device)); len(jobs) != 0 {
		t.Fatalf("an import's changes = %v", jobs)
	}
}
