package httpapi

import (
	"bytes"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/mail/smtptest"
)

// Service desks and request forms, tasks 2.2b, 2.3b, 2.4 and 2.6 (OpenSpec
// change desk-forms): the form page and its embedding, attachments,
// email confirmation and the request emails.

// withWeb mounts a web app (the fake one) so the page routes exist.
func withWeb(h http.Handler) Option {
	return func(s *Server) { s.web = h }
}

func TestEmbedOrigin(t *testing.T) {
	for in, want := range map[string]string{
		"https://example.ch":                   "https://example.ch",
		"https://Example.CH/":                  "https://example.ch",
		"http://shop.example:8080":             "http://shop.example:8080",
		" https://xn--bcher-kva.example ":      "https://xn--bcher-kva.example",
		"https://example.ch/path":              "",
		"https://example.ch?x=1":               "",
		"https://example.ch#top":               "",
		"https://user@example.ch":              "",
		"https://*.example.ch":                 "",
		"*":                                    "",
		"'self'":                               "",
		"javascript:alert(1)":                  "",
		"data:text/html,x":                     "",
		"ftp://example.ch":                     "",
		"https://evil.example; script-src *":   "",
		"https://evil.example frame-src *":     "",
		"https://evil.example\nframe-src":      "",
		"https://-bad.example":                 "",
		"https://[::1]":                        "",
		"https://example.ch:99999999":          "",
		"https://exa'mple.ch":                  "",
		"HTTPS://example.ch":                   "https://example.ch",
		"https://example.ch:443":               "https://example.ch:443",
		"https://bücher.example":               "",
		"https://example.ch/%2e%2e":            "",
		"https://example.ch/..;frame-src *":    "",
		"https://example.ch:443;frame-src *":   "",
		"https://exam ple.ch":                  "",
		"https://example.ch\t":                 "https://example.ch",
		"https://example.ch/ ; script-src *":   "",
		"https://example.ch/;script-src *":     "",
		"https://example.ch/,https://evil.com": "",
	} {
		got, ok := embedOrigin(in)
		if got != want || ok != (want != "") {
			t.Errorf("embedOrigin(%q) = %q %v, want %q", in, got, ok, want)
		}
	}
	got := embedOrigins(json.RawMessage(`["https://a.example","https://A.example/","bad","https://b.example"]`))
	if strings.Join(got, " ") != "https://a.example https://b.example" {
		t.Fatalf("embedOrigins = %v", got)
	}
}

// TestFormPageEmbedding: /f/<token> is the task page document, not indexed,
// never stored; ?embed=1 lets only the form's allowed origins frame it, and
// every other case keeps frame-ancestors 'none' (desk-forms D4).
func TestFormPageEmbedding(t *testing.T) {
	d := newDeskEnvWith(t, withWeb(fakeWeb))
	page := func(path string) *http.Response {
		t.Helper()
		resp, body := d.anon.raw("GET", path, nil)
		if resp.StatusCode != 200 || !bytes.Contains(body, []byte("<!doctype html>")) {
			t.Fatalf("%s = %d %s", path, resp.StatusCode, body)
		}
		for h, want := range map[string]string{"X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store"} {
			if got := resp.Header.Get(h); got != want {
				t.Fatalf("%s %s = %q", path, h, got)
			}
		}
		return resp
	}
	framable := func(resp *http.Response) string {
		csp := resp.Header.Get("Content-Security-Policy")
		_, fa, _ := strings.Cut(csp, "frame-ancestors ")
		fa, _, _ = strings.Cut(fa, ";")
		if fa != "'none'" && resp.Header.Get("X-Frame-Options") != "" {
			t.Fatalf("framable with X-Frame-Options %q", resp.Header.Get("X-Frame-Options"))
		}
		return fa
	}
	// No origins: nobody frames it, embedded or not.
	if fa := framable(page("/f/" + d.token + "?embed=1")); fa != "'none'" {
		t.Fatalf("no origins = %q", fa)
	}
	d.syncOps(d.alice, deskOp("form", d.form, "origins", []string{"https://example.ch", "https://evil.example; script-src *", "https://shop.example/"}))
	if fa := framable(page("/f/" + d.token + "?embed=1")); fa != "https://example.ch https://shop.example" {
		t.Fatalf("origins = %q", fa)
	}
	// Only the embed view is framable; an unknown or revoked link never is.
	if resp := page("/f/" + d.token); framable(resp) != "'none'" || resp.Header.Get("X-Frame-Options") != "DENY" {
		t.Fatalf("not embedded = %v", resp.Header)
	}
	if fa := framable(page("/f/otf_" + strings.Repeat("A", 43) + "?embed=1")); fa != "'none'" {
		t.Fatalf("unknown link = %q", fa)
	}
	// Turning the desk's switch off makes the form unusable, and unframable.
	resp, out := d.alice.do("PUT", "/api/v1/settings/desks", map[string]any{"enabled": false})
	d.alice.mustStatus(resp, 200, out)
	if fa := framable(page("/f/" + d.token + "?embed=1")); fa != "'none'" {
		t.Fatalf("switch off = %q", fa)
	}
	resp, out = d.alice.do("PUT", "/api/v1/settings/desks", map[string]any{"enabled": true})
	d.alice.mustStatus(resp, 200, out)
	resp, out = d.alice.do("DELETE", "/api/v1/forms/"+d.form+"/link", nil)
	d.alice.mustStatus(resp, 204, out)
	if fa := framable(page("/f/" + d.token + "?embed=1")); fa != "'none'" {
		t.Fatalf("revoked = %q", fa)
	}
}

// formFilePart is one file of a multipart submission.
type formFilePart struct {
	name string
	data []byte
}

var (
	pngBytes = append([]byte("\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"), bytes.Repeat([]byte{0}, 64)...)
	pdfBytes = []byte("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n1 0 obj\n<<>>\nendobj\n")
	docBytes = append([]byte("PK\x03\x04"), bytes.Repeat([]byte{1}, 64)...)
)

// submitFiles posts the visitor's values and files as multipart/form-data.
func (d *deskEnv) submitFiles(values url.Values, files ...formFilePart) (int, map[string]any) {
	d.anon.t.Helper()
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	for k, v := range values {
		_ = mw.WriteField(k, v[0])
	}
	for _, f := range files {
		fw, _ := mw.CreateFormFile("attachments", f.name)
		_, _ = fw.Write(f.data)
	}
	_ = mw.Close()
	resp, raw := d.anon.raw("POST", "/api/v1/forms/"+d.token+"/submit", buf.Bytes(), "Content-Type", mw.FormDataContentType())
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	return resp.StatusCode, out
}

// storedFiles counts the files in the data directory's attachments and tmp.
func storedFiles(t *testing.T, s *Server) (stored, tmp int) {
	t.Helper()
	_ = filepath.WalkDir(filepath.Join(s.cfg.DataDir, "attachments"), func(_ string, e os.DirEntry, _ error) error {
		if e != nil && !e.IsDir() {
			stored++
		}
		return nil
	})
	entries, _ := os.ReadDir(filepath.Join(s.cfg.DataDir, "tmp"))
	return stored, len(entries)
}

// TestFormAttachments: a form that takes files accepts at most 3 of the
// allowed types, checked by their bytes and stored as the request's
// attachments; everything else is refused and leaves no file behind
// (desk-forms D5).
func TestFormAttachments(t *testing.T) {
	d := newDeskEnv(t)
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	// The form takes no files until its owner says so.
	if status, out := d.submitFiles(d.visitor(stamp, nil), formFilePart{"a.png", pngBytes}); status != 400 || !strings.Contains(mustMarshal(out), "takes no files") {
		t.Fatalf("no files = %d %v", status, out)
	}
	d.syncOps(d.alice, deskOp("form", d.form, "attachments", true))
	def, stamp := d.load()
	att, _ := def["files"].(map[string]any)
	if def["attachments"] != true || att == nil || att["maxFiles"] != 3.0 || att["maxFileBytes"] != float64(formMaxFileBytes) || !strings.Contains(mustMarshal(att["types"]), ".pdf") {
		t.Fatalf("definition attachments = %v", def["attachments"])
	}
	d.alice.now.Advance(5 * time.Second)
	for name, c := range map[string]struct {
		files  []formFilePart
		status int
		says   string
	}{
		"four files":   {[]formFilePart{{"1.png", pngBytes}, {"2.png", pngBytes}, {"3.png", pngBytes}, {"4.png", pngBytes}}, 400, "at most 3"},
		"svg":          {[]formFilePart{{"logo.svg", []byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`)}}, 400, "only PDF"},
		"html":         {[]formFilePart{{"page.html", []byte("<html><script>alert(1)</script>")}}, 400, "only PDF"},
		"no extension": {[]formFilePart{{"photo", pngBytes}}, 400, "only PDF"},
		"html as png":  {[]formFilePart{{"photo.png", []byte("<html><script>alert(1)</script></html>")}}, 400, "not the kind"},
		"pdf as docx":  {[]formFilePart{{"letter.docx", pdfBytes}}, 400, "not the kind"},
		"empty":        {[]formFilePart{{"empty.pdf", nil}}, 400, "empty"},
		"oversized":    {[]formFilePart{{"big.pdf", append(append([]byte{}, pdfBytes...), make([]byte, formMaxFileBytes)...)}}, 413, "at most"},
	} {
		status, out := d.submitFiles(d.visitor(stamp, nil), c.files...)
		if status != c.status || !strings.Contains(mustMarshal(out), c.says) {
			t.Fatalf("%s = %d %v", name, status, out)
		}
	}
	if stored, tmp := storedFiles(t, d.alice.server); stored != 0 || tmp != 0 || len(d.requests()) != 0 {
		t.Fatalf("refusals left %d files, %d temporary, %d requests", stored, tmp, len(d.requests()))
	}
	// A bot's files are dropped with it.
	d.anon = newClientAt(d.alice, "10.9.0.8")
	if status, out := d.submitFiles(d.visitor(stamp, map[string]string{formHoneypot: "x"}), formFilePart{"a.png", pngBytes}); status != 201 {
		t.Fatalf("bot = %d %v", status, out)
	}
	if stored, tmp := storedFiles(t, d.alice.server); stored != 0 || tmp != 0 {
		t.Fatalf("a bot left %d files, %d temporary", stored, tmp)
	}
	status, out := d.submitFiles(d.visitor(stamp, nil), formFilePart{"Display photo.PNG", pngBytes}, formFilePart{"../../etc/quote.pdf", pdfBytes},
		formFilePart{"Inventory.docx", docBytes})
	if status != 201 {
		t.Fatalf("with files = %d %v", status, out)
	}
	task := d.requests()[0]["id"].(string)
	resp, list := d.alice.do("GET", "/api/v1/tasks/"+task+"/attachments", nil)
	d.alice.mustStatus(resp, 200, list)
	got := map[string]map[string]any{}
	for _, x := range list["attachments"].([]any) {
		a := x.(map[string]any)
		got[a["name"].(string)] = a
	}
	if len(got) != 3 || got["Display photo.PNG"]["mime"] != "image/png" || got["quote.pdf"]["mime"] != "application/pdf" ||
		got["Inventory.docx"]["mime"] != "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || got["quote.pdf"]["uploaded"] != true {
		t.Fatalf("attachments = %v", list)
	}
	resp, raw := d.alice.raw("GET", "/api/v1/attachments/"+got["quote.pdf"]["id"].(string)+"/content", nil)
	if resp.StatusCode != 200 || !bytes.Equal(raw, pdfBytes) {
		t.Fatalf("content = %d", resp.StatusCode)
	}
	// The request page keeps the files to the team.
	_, after, _ := strings.Cut(out["pageLink"].(string), "/t/")
	secret, _, _ := strings.Cut(after, "/")
	if resp, raw := d.anon.raw("GET", "/api/v1/pages/"+secret, nil); resp.StatusCode != 200 || bytes.Contains(raw, []byte("quote.pdf")) {
		t.Fatalf("page = %d %s", resp.StatusCode, raw)
	}
	// The server's attachment switch closes the form to files.
	resp, out = d.alice.do("PUT", "/api/v1/settings/attachments", map[string]any{"enabled": false, "max_file_mb": 25, "quota_mb": 0})
	d.alice.mustStatus(resp, 200, out)
	if def, _ := d.load(); def["attachments"] != false || def["files"] != nil {
		t.Fatalf("attachments off = %v", def)
	}
}

// TestFormAttachmentsQuota: a form's files count to its link creator's quota.
func TestFormAttachmentsQuota(t *testing.T) {
	d := newDeskEnv(t)
	resp, out := d.alice.do("PUT", "/api/v1/settings/attachments", map[string]any{"enabled": true, "max_file_mb": 1, "quota_mb": 1})
	d.alice.mustStatus(resp, 200, out)
	d.syncOps(d.alice, deskOp("form", d.form, "attachments", true))
	def, stamp := d.load()
	if def["files"].(map[string]any)["maxFileBytes"] != float64(1<<20) {
		t.Fatalf("per-file limit = %v", def["files"])
	}
	d.alice.now.Advance(5 * time.Second)
	big := append(append([]byte{}, pdfBytes...), make([]byte, 700<<10)...)
	if status, out := d.submitFiles(d.visitor(stamp, nil), formFilePart{"a.pdf", big}); status != 201 {
		t.Fatalf("first = %d %v", status, out)
	}
	status, out := d.submitFiles(d.visitor(stamp, nil), formFilePart{"b.pdf", big})
	if status != 409 || errCode(out) != "form_unavailable" {
		t.Fatalf("over the quota = %d %v", status, out)
	}
	if len(d.requests()) != 1 {
		t.Fatalf("requests = %d", len(d.requests()))
	}
}

// mailDesk is a desk with outgoing email and a base URL.
func mailDesk(t *testing.T, opts ...Option) (*deskEnv, *smtptest.Server) {
	t.Helper()
	srv := smtptest.New(t, smtptest.Options{User: "todo", Pass: "hunter2"})
	d := newDeskEnvWith(t, append([]Option{withTestMail(srv), withBaseURL(testBaseURL)}, opts...)...)
	d.alice.configureMail(srv)
	return d, srv
}

// messagesTo are the bodies of the messages to addr whose subject has kind's
// English subject start.
func messagesTo(t *testing.T, srv *smtptest.Server, addr string) []string {
	t.Helper()
	var out []string
	for _, m := range srv.Messages() {
		if len(m.To) == 1 && m.To[0] == addr {
			out = append(out, mailBody(t, m))
		}
	}
	return out
}

// confirmSecret is the secret of the latest confirmation link mailed to addr.
func confirmSecret(t *testing.T, srv *smtptest.Server, addr, token string) string {
	t.Helper()
	msgs := messagesTo(t, srv, addr)
	if len(msgs) == 0 {
		t.Fatal("no confirmation mailed")
	}
	_, after, ok := strings.Cut(msgs[len(msgs)-1], testBaseURL+"/f/"+token+"#confirm=")
	if !ok {
		t.Fatalf("no confirmation link in %q", msgs[len(msgs)-1])
	}
	secret, _, _ := strings.Cut(after, "\n")
	return strings.TrimSpace(secret)
}

func (d *deskEnv) confirm(secret string) (int, map[string]any) {
	d.anon.t.Helper()
	resp, out := d.anon.do("POST", "/api/v1/forms/"+d.token+"/confirm", map[string]any{"secret": secret})
	return resp.StatusCode, out
}

// TestFormEmailConfirmation: with confirm_email, a submission creates nothing
// until the link mailed to its requester is opened, and then exactly one
// request; a used, expired or unknown confirmation creates nothing
// (desk-forms D5).
func TestFormEmailConfirmation(t *testing.T) {
	d, srv := mailDesk(t)
	d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", true), deskOp("form", d.form, "attachments", true))
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	status, out := d.submitFiles(d.visitor(stamp, nil), formFilePart{"photo.png", pngBytes})
	if status != 202 || out["confirmEmail"] != true {
		t.Fatalf("submit = %d %v", status, out)
	}
	if list := d.requests(); len(list) != 0 {
		t.Fatalf("created before the confirmation: %v", list)
	}
	secret := confirmSecret(t, srv, "mara@example.ch", d.token)
	msg := messagesTo(t, srv, "mara@example.ch")[0]
	if strings.Contains(msg, "Printer") || !strings.Contains(msg, "24 hours") {
		t.Fatalf("confirmation message = %q", msg)
	}
	// A bot's submission looks the same and mails nothing.
	if status, out := d.submit(d.visitor(stamp, map[string]string{formHoneypot: "x", "email": "victim@example.com"})); status != 202 || out["confirmEmail"] != true {
		t.Fatalf("bot = %d %v", status, out)
	}
	if n := len(messagesTo(t, srv, "victim@example.com")); n != 0 {
		t.Fatalf("a bot caused %d messages", n)
	}
	// Opened twice at once: one request.
	var wg sync.WaitGroup
	codes := make(chan int, 4)
	for range 4 {
		wg.Go(func() {
			status, _ := d.confirm(secret)
			codes <- status
		})
	}
	wg.Wait()
	close(codes)
	created := 0
	for c := range codes {
		switch c {
		case 201:
			created++
		case 404:
		default:
			t.Fatalf("confirm = %d", c)
		}
	}
	list := d.requests()
	if created != 1 || len(list) != 1 {
		t.Fatalf("created %d, requests %d", created, len(list))
	}
	resp, atts := d.alice.do("GET", "/api/v1/tasks/"+list[0]["id"].(string)+"/attachments", nil)
	if resp.StatusCode != 200 || len(atts["attachments"].([]any)) != 1 {
		t.Fatalf("attachments = %v", atts)
	}
	// Replayed.
	if status, out := d.confirm(secret); status != 404 || errCode(out) != "confirmation_invalid" {
		t.Fatalf("replay = %d %v", status, out)
	}
	// Expired: a day later nothing is created, and its file is removed.
	d.anon = newClientAt(d.alice, "10.9.0.9")
	_, stamp = d.load()
	d.alice.now.Advance(5 * time.Second)
	if status, out := d.submitFiles(d.visitor(stamp, map[string]string{"email": "late@example.ch"}), formFilePart{"late.png", pngBytes}); status != 202 {
		t.Fatalf("second = %d %v", status, out)
	}
	late := confirmSecret(t, srv, "late@example.ch", d.token)
	before, _ := storedFiles(t, d.alice.server)
	d.alice.now.Advance(25 * time.Hour)
	if status, out := d.confirm(late); status != 404 || errCode(out) != "confirmation_invalid" {
		t.Fatalf("expired = %d %v", status, out)
	}
	if after, _ := storedFiles(t, d.alice.server); after != before-1 {
		t.Fatalf("expired files: %d before, %d after", before, after)
	}
	// Unknown, and of another form's link.
	for _, s := range []string{"", "otq_" + strings.Repeat("A", 43), late + "x"} {
		if status, out := d.confirm(s); status != 404 && status != 400 {
			t.Fatalf("confirm %q = %d %v", s, status, out)
		}
	}
}

// TestFormConfirmationNeedsMail: without outgoing email a form that needs
// confirmation creates nothing.
func TestFormConfirmationNeedsMail(t *testing.T) {
	d := newDeskEnv(t)
	d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", true))
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	if status, out := d.submit(d.visitor(stamp, nil)); status != 409 || errCode(out) != "confirmation_unavailable" {
		t.Fatalf("submit = %d %v", status, out)
	}
}

// TestFormConfirmationMailLimit: one form can't spend the server's mail: its
// visitors cause at most formMailsPerHour confirmations an hour.
func TestFormConfirmationMailLimit(t *testing.T) {
	d, srv := mailDesk(t)
	d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", true))
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	limited := 0
	for i := range formMailsPerHour + 5 {
		d.anon = newClientAt(d.alice, "10.8.0."+strconv.Itoa(i+1))
		status, _ := d.submit(d.visitor(stamp, map[string]string{"email": "v" + strconv.Itoa(i) + "@example.com"}))
		if status == 429 {
			limited++
		}
	}
	if limited != 5 || len(srv.Messages()) != formMailsPerHour {
		t.Fatalf("limited %d, sent %d", limited, len(srv.Messages()))
	}
}

// TestRequestEmails: a requester who confirmed their address gets the
// received message with the page link, a public reply's text and the
// resolution, never an internal note; a guest's own reply mails nothing
// (desk-forms D8).
func TestRequestEmails(t *testing.T) {
	d, srv := mailDesk(t)
	task, secret := d.submitRequestMailed(t, srv)
	msgs := messagesTo(t, srv, "mara@example.ch")
	if len(msgs) != 2 || !strings.Contains(msgs[1], "Printer shows error E04") || !strings.Contains(msgs[1], testBaseURL+"/t/"+secret+"/request") {
		t.Fatalf("received = %v", msgs)
	}
	// An internal note mails nothing; a public reply mails its text.
	resp, c := d.bob.do("POST", "/api/v1/tasks/"+task+"/comments", map[string]any{"body": "Customer is on the old firmware"})
	d.bob.mustStatus(resp, 201, c)
	d.syncOps(d.bob,
		deskOp("comment", "reply-1", "task_id", task), deskOp("comment", "reply-1", "author_id", d.ids["bob"]),
		deskOp("comment", "reply-1", "body", "Please send a photo of the display"), deskOp("comment", "reply-1", "created_at", time.Now().UnixMilli()),
		deskOp("comment", "reply-1", "visibility", "public"),
		deskOp("task", task, "request_status", "waiting"),
	)
	d.alice.server.requestMails.Wait()
	msgs = messagesTo(t, srv, "mara@example.ch")
	if len(msgs) != 3 || !strings.Contains(msgs[2], "Please send a photo of the display") {
		t.Fatalf("reply = %v", msgs)
	}
	for _, m := range msgs {
		if strings.Contains(m, "old firmware") || strings.Contains(m, "bob@example.com") {
			t.Fatalf("an internal note or a member's address reached the requester: %q", m)
		}
	}
	// Each later message carries a link minted for it (only its hash is
	// stored), which opens the same page.
	minted := pageSecret(t, msgs[2])
	if minted == secret {
		t.Fatal("the reply carries the page's own secret: it was kept in plaintext")
	}
	if resp, raw := d.anon.raw("GET", "/api/v1/pages/"+minted, nil); resp.StatusCode != 200 || !bytes.Contains(raw, []byte("Please send a photo")) {
		t.Fatalf("minted link = %d %s", resp.StatusCode, raw)
	}
	var plain int
	_ = d.alice.db.QueryRow(`SELECT COUNT(*) FROM pragma_table_info('request_page_mail') WHERE name = 'secret'`).Scan(&plain)
	if plain != 0 {
		t.Fatal("request_page_mail keeps a plaintext secret")
	}
	// The requester's own reply on the page mails nothing.
	resp, reply := d.anon.do("POST", "/api/v1/pages/"+minted+"/replies", map[string]any{"body": "Photo attached"})
	d.anon.mustStatus(resp, 201, reply)
	d.alice.server.requestMails.Wait()
	if n := len(messagesTo(t, srv, "mara@example.ch")); n != 3 {
		t.Fatalf("after the guest's reply: %d messages", n)
	}
	// Resolved.
	resp, out := d.bob.do("PATCH", "/api/v1/tasks/"+task, map[string]any{"request_status": "resolved"})
	d.bob.mustStatus(resp, 200, out)
	d.alice.server.requestMails.Wait()
	msgs = messagesTo(t, srv, "mara@example.ch")
	if len(msgs) != 4 || !strings.Contains(msgs[3], "resolved") || !strings.Contains(msgs[3], "Printer shows error E04") {
		t.Fatalf("resolved = %v", msgs)
	}
	// A revoked page sends nothing more: its links are gone, minted ones too.
	resp, out = d.alice.do("DELETE", "/api/v1/tasks/"+task+"/page", nil)
	d.alice.mustStatus(resp, 204, out)
	if resp, _ := d.anon.raw("GET", "/api/v1/pages/"+minted, nil); resp.StatusCode != 404 {
		t.Fatalf("minted link after revoking = %d", resp.StatusCode)
	}
	d.syncOps(d.bob,
		deskOp("comment", "reply-2", "task_id", task), deskOp("comment", "reply-2", "author_id", d.ids["bob"]),
		deskOp("comment", "reply-2", "body", "Anything else?"), deskOp("comment", "reply-2", "created_at", time.Now().UnixMilli()),
		deskOp("comment", "reply-2", "visibility", "public"),
	)
	d.alice.server.requestMails.Wait()
	if n := len(messagesTo(t, srv, "mara@example.ch")); n != 4 {
		t.Fatalf("after revoking: %d messages", n)
	}
}

// pageSecret is the request page secret of the link in a message.
func pageSecret(t *testing.T, msg string) string {
	t.Helper()
	_, after, ok := strings.Cut(msg, testBaseURL+"/t/")
	if !ok {
		t.Fatalf("no page link in %q", msg)
	}
	secret, _, _ := strings.Cut(after, "/")
	return secret
}

// TestRequestEmailsOnlyOnRequests: a public comment outside a request mails
// nobody.
func TestRequestEmailsOnlyOnRequests(t *testing.T) {
	d, srv := mailDesk(t)
	before := len(srv.Messages())
	d.syncOps(d.alice,
		deskOp("comment", "c-1", "task_id", d.task), deskOp("comment", "c-1", "author_id", d.ids["alice"]),
		deskOp("comment", "c-1", "body", "Hello"), deskOp("comment", "c-1", "created_at", time.Now().UnixMilli()),
		deskOp("comment", "c-1", "visibility", "public"),
		deskOp("task", d.task, "request_status", "resolved"),
	)
	d.alice.server.requestMails.Wait()
	if n := len(srv.Messages()); n != before {
		t.Fatalf("%d messages about a task without a requester", n-before)
	}
}

// TestRequestRESTShapes (desk-forms 4.1): a comment's visibility is written
// through REST at creation only, and a desk's forms are read by its members.
func TestRequestRESTShapes(t *testing.T) {
	d, srv := mailDesk(t)
	task, _ := d.submitRequestMailed(t, srv)
	resp, out := d.bob.do("POST", "/api/v1/tasks/"+task+"/comments", map[string]any{"body": "We ordered the part", "visibility": "public"})
	d.bob.mustStatus(resp, 201, out)
	if out["visibility"] != "public" {
		t.Fatalf("comment = %v", out)
	}
	d.alice.server.requestMails.Wait()
	if msgs := messagesTo(t, srv, "mara@example.ch"); len(msgs) != 3 || !strings.Contains(msgs[2], "We ordered the part") {
		t.Fatalf("messages = %v", msgs)
	}
	id := out["id"].(string)
	if resp, out := d.bob.do("POST", "/api/v1/tasks/"+task+"/comments", map[string]any{"body": "x", "visibility": "everyone"}); resp.StatusCode != 400 {
		t.Fatalf("bad visibility = %d %v", resp.StatusCode, out)
	}
	if resp, out := d.bob.do("PATCH", "/api/v1/comments/"+id, map[string]any{"visibility": ""}); resp.StatusCode != 400 {
		t.Fatalf("visibility changed = %d %v", resp.StatusCode, out)
	}
	resp, out = d.bob.do("GET", "/api/v1/projects/"+d.project+"/forms", nil)
	d.bob.mustStatus(resp, 200, out)
	forms := out["forms"].([]any)
	if len(forms) != 1 || forms[0].(map[string]any)["name"] != "Hardware problem" || forms[0].(map[string]any)["presets"] == nil {
		t.Fatalf("forms = %v", out)
	}
	if resp, out := d.carol.do("GET", "/api/v1/projects/"+d.project+"/forms", nil); resp.StatusCode != 404 {
		t.Fatalf("outsider = %d %v", resp.StatusCode, out)
	}
	if resp, out := d.anon.do("GET", "/api/v1/projects/"+d.project+"/forms", nil); resp.StatusCode != 401 {
		t.Fatalf("anonymous = %d %v", resp.StatusCode, out)
	}
}

// submitRequestMailed submits a request on a form with email confirmation,
// confirms it as its requester and returns its task id and its page's
// secret, read from the received message (the second to mara@example.ch).
func (d *deskEnv) submitRequestMailed(t *testing.T, srv *smtptest.Server) (string, string) {
	t.Helper()
	d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", true))
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	if status, out := d.submit(d.visitor(stamp, nil)); status != 202 {
		t.Fatalf("submit = %d %v", status, out)
	}
	if status, out := d.confirm(confirmSecret(t, srv, "mara@example.ch", d.token)); status != 201 || out["pageLink"] != "" || out["emailed"] != true {
		t.Fatalf("confirm = %d %v", status, out)
	}
	msgs := messagesTo(t, srv, "mara@example.ch")
	return d.requests()[0]["id"].(string), pageSecret(t, msgs[len(msgs)-1])
}

// TestRequestFormsDeniedOnDemo: a demo instance serves no form page, takes no
// submission and confirms nothing (desk-forms D7).
func TestRequestFormsDeniedOnDemo(t *testing.T) {
	d := newDemoServer(t)
	v := d.anonymous()
	token := "otf_" + strings.Repeat("A", 43)
	for _, c := range []struct{ method, path string }{
		{"GET", "/f/" + token}, {"GET", "/f/" + token + "?embed=1"}, {"GET", "/api/v1/forms/" + token},
		{"POST", "/api/v1/forms/" + token + "/submit"}, {"POST", "/api/v1/forms/" + token + "/confirm"},
	} {
		resp, out := v.do(c.method, c.path, map[string]any{"secret": "otq_x"})
		if resp.StatusCode != 403 || errCode(out) != "demo_restricted" {
			t.Fatalf("%s %s = %d %v", c.method, c.path, resp.StatusCode, out)
		}
	}
}

// TestFormConfirmationRefusedWithEncryption: a confirmation opened after the
// link's creator turned on end-to-end encryption creates nothing.
func TestFormConfirmationRefusedWithEncryption(t *testing.T) {
	d, srv := mailDesk(t)
	d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", true))
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	if status, out := d.submit(d.visitor(stamp, nil)); status != 202 {
		t.Fatalf("submit = %d %v", status, out)
	}
	secret := confirmSecret(t, srv, "mara@example.ch", d.token)
	resp, out := d.alice.do("PUT", "/api/v1/encryption/keys", keyRecord(1, 7))
	d.alice.mustStatus(resp, 201, out)
	if status, out := d.confirm(secret); status != 404 || errCode(out) != "form_invalid" {
		t.Fatalf("confirm = %d %v", status, out)
	}
}
