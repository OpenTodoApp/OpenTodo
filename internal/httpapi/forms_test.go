package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"mime/multipart"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Service desks and request forms (OpenSpec change desk-forms, tasks 1.3,
// 2.1–2.3 and 2.5).

// deskEnv is a shared desk "Support" owned by alice, bob its editor, with one
// form whose link anon (a visitor without an account) uses.
type deskEnv struct {
	*shareEnv
	anon          *env
	form, section string
	token         string
}

func (d *deskEnv) syncOps(by *env, ops ...map[string]any) {
	by.t.Helper()
	resp, out := by.do("POST", "/api/v1/sync", map[string]any{"device": "dev-desk", "cursor": 0, "ops": ops})
	by.mustStatus(resp, 200, out)
	if rej, _ := out["rejected"].([]any); len(rej) > 0 {
		by.t.Fatalf("rejected: %v", rej)
	}
}

func deskOp(entity, id, field string, value any) map[string]any {
	return map[string]any{"id": ids.New(), "entity": entity, "entityId": id,
		"field": field, "value": value, "ts": time.Now().UnixMilli(), "device": "dev-desk"}
}

// newDeskEnv turns desks on, makes alice's project a desk and gives it a form
// with a title, a description and a required priority, and a link.
func newDeskEnv(t *testing.T) *deskEnv {
	t.Helper()
	return newDeskEnvWith(t)
}

// newDeskEnvWith is newDeskEnv with server options.
func newDeskEnvWith(t *testing.T, opts ...Option) *deskEnv {
	t.Helper()
	se := newShareEnvWith(t, opts...)
	se.share(se.alice, "bob@example.com", "editor")
	d := &deskEnv{shareEnv: se, anon: newClientAt(se.alice, "10.9.0.1"), form: "form-1", section: "sec-1"}
	resp, out := se.alice.do("PUT", "/api/v1/settings/desks", map[string]any{"enabled": true})
	se.alice.mustStatus(resp, 200, out)
	resp, out = se.alice.do("PATCH", "/api/v1/projects/"+se.project, map[string]any{"desk": true})
	se.alice.mustStatus(resp, 200, out)
	resp, out = se.alice.do("POST", "/api/v1/sections", map[string]any{"name": "Inbound", "project_id": se.project})
	se.alice.mustStatus(resp, 201, out)
	d.section = out["id"].(string)
	fields := []map[string]any{
		{"key": "subject", "target": "title", "label": "What happened?", "required": true},
		{"key": "details", "target": "description", "label": "Details", "help": "Steps, error codes"},
		{"key": "urgency", "target": "priority", "label": "Urgency"},
	}
	d.syncOps(se.alice,
		deskOp("form", d.form, "project_id", se.project),
		deskOp("form", d.form, "name", "Hardware problem"),
		deskOp("form", d.form, "fields", fields),
		deskOp("form", d.form, "presets", map[string]any{"section_id": d.section, "billable": true}),
		deskOp("form", d.form, "confirmation", "Thanks, we are on it."),
		deskOp("form", d.form, "created_at", 1),
	)
	resp, out = se.alice.do("POST", "/api/v1/forms/"+d.form+"/link", nil)
	se.alice.mustStatus(resp, 201, out)
	_, d.token, _ = strings.Cut(out["link"].(string), "/f/")
	// Behind real time, so a device's later op (stamped with real time) wins.
	se.alice.now.Freeze(time.Now().Add(-time.Minute))
	return d
}

// load reads the form as the visitor does and returns its stamp.
func (d *deskEnv) load() (map[string]any, string) {
	d.anon.t.Helper()
	resp, out := d.anon.do("GET", "/api/v1/forms/"+d.token, nil)
	d.anon.mustStatus(resp, 200, out)
	return out, out["stamp"].(string)
}

// submit posts values as a urlencoded form after the minimum fill time.
func (d *deskEnv) submit(values url.Values) (int, map[string]any) {
	d.anon.t.Helper()
	resp, raw := d.anon.raw("POST", "/api/v1/forms/"+d.token+"/submit", []byte(values.Encode()), "Content-Type", "application/x-www-form-urlencoded")
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	return resp.StatusCode, out
}

func (d *deskEnv) visitor(stamp string, extra map[string]string) url.Values {
	v := url.Values{"name": {"Mara Keller"}, "email": {"mara@example.ch"}, "stamp": {stamp}, "subject": {"Printer shows error E04"},
		"details": {"Since this morning"}, "urgency": {"2"}}
	for k, x := range extra {
		v.Set(k, x)
	}
	return v
}

func (d *deskEnv) requests() []map[string]any {
	d.alice.t.Helper()
	resp, out := d.alice.do("GET", "/api/v1/tasks?project_id="+d.project, nil)
	d.alice.mustStatus(resp, 200, out)
	var list []map[string]any
	for _, x := range out["tasks"].([]any) {
		if task := x.(map[string]any); task["requester"] != nil {
			list = append(list, task)
		}
	}
	return list
}

func TestDeskModeNeedsTheSwitch(t *testing.T) {
	se := newShareEnv(t)
	p := "/api/v1/projects/" + se.project
	anon := newClientAt(se.alice, "10.9.0.2")
	if resp, out := anon.do("PATCH", p, map[string]any{"desk": true}); resp.StatusCode != 401 {
		t.Fatalf("anonymous = %d %v", resp.StatusCode, out)
	}
	resp, out := se.alice.do("PATCH", p, map[string]any{"desk": true})
	if resp.StatusCode != 409 || errCode(out) != "desk_unavailable" || !strings.Contains(out["error"].(map[string]any)["message"].(string), "not enabled") {
		t.Fatalf("switch off = %d %v", resp.StatusCode, out)
	}
	resp, out = se.alice.do("PUT", "/api/v1/settings/desks", map[string]any{"enabled": true})
	se.alice.mustStatus(resp, 200, out)
	if resp, out := se.bob.do("PUT", "/api/v1/settings/desks", map[string]any{"enabled": false}); resp.StatusCode != 403 {
		t.Fatalf("a member changed the switch: %d %v", resp.StatusCode, out)
	}
	resp, out = se.alice.do("PATCH", p, map[string]any{"desk": true})
	se.alice.mustStatus(resp, 200, out)
	if out["desk"] != true {
		t.Fatalf("desk = %v", out["desk"])
	}
	resp, out = se.alice.do("PATCH", "/api/v1/tasks/"+se.task, map[string]any{"request_status": "pending"})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("unknown status = %d %v", resp.StatusCode, out)
	}
}

func TestFormLinkManagement(t *testing.T) {
	d := newDeskEnv(t)
	p := "/api/v1/forms/" + d.form + "/link"
	if resp, out := d.anon.do("POST", p, nil); resp.StatusCode != 401 {
		t.Fatalf("anonymous = %d %v", resp.StatusCode, out)
	}
	if resp, out := d.bob.do("POST", p, nil); resp.StatusCode != 403 || errCode(out) != "forbidden" {
		t.Fatalf("editor = %d %v", resp.StatusCode, out)
	}
	if resp, out := d.carol.do("POST", p, nil); resp.StatusCode != 404 {
		t.Fatalf("stranger = %d %v", resp.StatusCode, out)
	}
	resp, out := d.alice.do("GET", p, nil)
	d.alice.mustStatus(resp, 200, out)
	if out["formId"] != d.form || out["link"] != nil {
		t.Fatalf("status = %v", out)
	}
	d.load()
	// A new link replaces the old one.
	resp, out = d.alice.do("POST", p, nil)
	d.alice.mustStatus(resp, 201, out)
	old := d.token
	_, d.token, _ = strings.Cut(out["link"].(string), "/f/")
	if resp, out := d.anon.do("GET", "/api/v1/forms/"+old, nil); resp.StatusCode != 404 || errCode(out) != "form_invalid" {
		t.Fatalf("replaced link = %d %v", resp.StatusCode, out)
	}
	d.load()
	resp, out = d.alice.do("DELETE", p, nil)
	d.alice.mustStatus(resp, 204, out)
	if resp, out := d.anon.do("GET", "/api/v1/forms/"+d.token, nil); resp.StatusCode != 404 || errCode(out) != "form_invalid" {
		t.Fatalf("revoked = %d %v", resp.StatusCode, out)
	}
}

func TestFormUseTimeChecks(t *testing.T) {
	d := newDeskEnv(t)
	d.load()
	// The project stops being a desk: the link answers like an unknown one.
	resp, out := d.alice.do("PATCH", "/api/v1/projects/"+d.project, map[string]any{"desk": false})
	d.alice.mustStatus(resp, 200, out)
	if resp, out := d.anon.do("GET", "/api/v1/forms/"+d.token, nil); resp.StatusCode != 404 || errCode(out) != "form_invalid" {
		t.Fatalf("not a desk = %d %v", resp.StatusCode, out)
	}
	resp, out = d.alice.do("PATCH", "/api/v1/projects/"+d.project, map[string]any{"desk": true})
	d.alice.mustStatus(resp, 200, out)
	d.load()
	// The owner turns desks off.
	resp, out = d.alice.do("PUT", "/api/v1/settings/desks", map[string]any{"enabled": false})
	d.alice.mustStatus(resp, 200, out)
	if resp, out := d.anon.do("GET", "/api/v1/forms/"+d.token, nil); resp.StatusCode != 404 || errCode(out) != "form_invalid" {
		t.Fatalf("switch off = %d %v", resp.StatusCode, out)
	}
	if resp, out := d.anon.do("GET", "/api/v1/forms/otf_"+strings.Repeat("A", 43), nil); resp.StatusCode != 404 || errCode(out) != "form_invalid" {
		t.Fatalf("unknown = %d %v", resp.StatusCode, out)
	}
}

func TestFormDefinitionShowsNoInternals(t *testing.T) {
	d := newDeskEnv(t)
	resp, raw := d.anon.raw("GET", "/api/v1/forms/"+d.token, nil)
	if resp.StatusCode != 200 {
		t.Fatalf("status = %d %s", resp.StatusCode, raw)
	}
	for h, want := range map[string]string{"X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store"} {
		if got := resp.Header.Get(h); got != want {
			t.Fatalf("%s = %q", h, got)
		}
	}
	for _, secret := range []string{d.project, d.section, d.form, "presets", "billable", d.ids["alice"]} {
		if bytes.Contains(raw, []byte(secret)) {
			t.Fatalf("the form shows %q: %s", secret, raw)
		}
	}
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	fields := out["fields"].([]any)
	if out["name"] != "Hardware problem" || len(fields) != 3 || fields[0].(map[string]any)["kind"] != "text" || fields[1].(map[string]any)["help"] != "Steps, error codes" ||
		fields[2].(map[string]any)["kind"] != "priority" || out["honeypot"] != formHoneypot {
		t.Fatalf("form = %v", out)
	}
}

func TestFormSubmission(t *testing.T) {
	d := newDeskEnv(t)
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	status, out := d.submit(d.visitor(stamp, nil))
	if status != 201 || out["confirmation"] != "Thanks, we are on it." || !strings.Contains(out["pageLink"].(string), "/t/") {
		t.Fatalf("submit = %d %v", status, out)
	}
	list := d.requests()
	if len(list) != 1 {
		t.Fatalf("requests = %v", list)
	}
	task := list[0]
	req := task["requester"].(map[string]any)
	orig := task["origin"].(map[string]any)
	if task["title"] != "Printer shows error E04" || task["description"] != "Since this morning" || task["priority"] != 2.0 ||
		task["request_status"] != "new" || req["name"] != "Mara Keller" || req["email"] != "mara@example.ch" ||
		orig["kind"] != "form" || orig["id"] != d.form || orig["title"] != "Hardware problem" ||
		task["section_id"] != d.section || task["billable"] != true {
		t.Fatalf("request = %v", task)
	}
	// The request page shows the status and the requester's name, never the address.
	_, after, _ := strings.Cut(out["pageLink"].(string), "/t/")
	secret, label, _ := strings.Cut(after, "/")
	if label != "request" {
		t.Fatalf("label = %q", label)
	}
	resp, raw := d.anon.raw("GET", "/api/v1/pages/"+secret, nil)
	if resp.StatusCode != 200 || bytes.Contains(raw, []byte("mara@example.ch")) {
		t.Fatalf("page = %d %s", resp.StatusCode, raw)
	}
	var page map[string]any
	_ = json.Unmarshal(raw, &page)
	if r := page["request"].(map[string]any); r["status"] != "new" || r["requesterName"] != "Mara Keller" {
		t.Fatalf("page request = %v", page["request"])
	}
	// History names the form.
	resp, hist := d.alice.do("GET", "/api/v1/tasks/"+task["id"].(string)+"/history", nil)
	if resp.StatusCode != 200 || !strings.Contains(mustMarshal(hist), "Request form") {
		t.Fatalf("history = %v", hist)
	}
}

func mustMarshal(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func TestFormSubmissionRefusals(t *testing.T) {
	d := newDeskEnv(t)
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	for name, c := range map[string]struct {
		values url.Values
		code   string
		says   string
	}{
		"missing title": {d.visitor(stamp, map[string]string{"subject": " "}), "invalid_input", "subject"},
		"bad priority":  {d.visitor(stamp, map[string]string{"urgency": "9"}), "invalid_input", "urgency"},
		"no name":       {d.visitor(stamp, map[string]string{"name": ""}), "invalid_input", "name"},
		"bad email":     {d.visitor(stamp, map[string]string{"email": "Mara <mara@example.ch>"}), "invalid_input", "email"},
		"forged stamp":  {d.visitor(stamp+"0", nil), "form_expired", "reload"},
		"no stamp":      {d.visitor("", nil), "form_expired", "reload"},
	} {
		status, out := d.submit(c.values)
		if status != 400 || errCode(out) != c.code || !strings.Contains(out["error"].(map[string]any)["message"].(string), c.says) {
			t.Fatalf("%s = %d %v", name, status, out)
		}
	}
	// A file is refused: this form takes none.
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	for k, v := range d.visitor(stamp, nil) {
		_ = mw.WriteField(k, v[0])
	}
	fw, _ := mw.CreateFormFile("file", "x.pdf")
	_, _ = fw.Write([]byte("%PDF-1.4"))
	_ = mw.Close()
	resp, raw := d.anon.raw("POST", "/api/v1/forms/"+d.token+"/submit", buf.Bytes(), "Content-Type", mw.FormDataContentType())
	if resp.StatusCode != 400 || !bytes.Contains(raw, []byte("attachments")) {
		t.Fatalf("file = %d %s", resp.StatusCode, raw)
	}
	if list := d.requests(); len(list) != 0 {
		t.Fatalf("refusals created %v", list)
	}
	// The stamp expires after a day.
	d.alice.now.Advance(25 * time.Hour)
	if status, out := d.submit(d.visitor(stamp, nil)); status != 400 || errCode(out) != "form_expired" {
		t.Fatalf("day-old stamp = %d %v", status, out)
	}
}

func TestFormBotsSeeSuccess(t *testing.T) {
	d := newDeskEnv(t)
	_, stamp := d.load()
	// At once: too fast for a person.
	d.alice.now.Advance(time.Second)
	if status, out := d.submit(d.visitor(stamp, nil)); status != 201 || out["pageLink"] == nil {
		t.Fatalf("fast = %d %v", status, out)
	}
	d.alice.now.Advance(5 * time.Second)
	status, out := d.submit(d.visitor(stamp, map[string]string{formHoneypot: "https://spam.example"}))
	if status != 201 || out["confirmation"] != "Thanks, we are on it." {
		t.Fatalf("honeypot = %d %v", status, out)
	}
	// The fake page link leads nowhere.
	_, after, _ := strings.Cut(out["pageLink"].(string), "/t/")
	secret, _, _ := strings.Cut(after, "/")
	if resp, page := d.anon.do("GET", "/api/v1/pages/"+secret, nil); resp.StatusCode != 404 {
		t.Fatalf("fake page = %d %v", resp.StatusCode, page)
	}
	if list := d.requests(); len(list) != 0 {
		t.Fatalf("bots created %v", list)
	}
}

func TestFormRateLimitAndConfirmation(t *testing.T) {
	d := newDeskEnv(t)
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	for i := range formSubmitsPerHour {
		if status, out := d.submit(d.visitor(stamp, map[string]string{formHoneypot: "x"})); status != 201 {
			t.Fatalf("submission %d = %d %v", i, status, out)
		}
	}
	if status, out := d.submit(d.visitor(stamp, nil)); status != 429 || errCode(out) != "rate_limited" {
		t.Fatalf("over the limit = %d %v", status, out)
	}
	// Another address may still submit; a form that needs email confirmation
	// creates nothing until that is offered.
	d.anon = newClientAt(d.alice, "10.9.0.7")
	d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", true))
	if status, out := d.submit(d.visitor(stamp, nil)); status != 409 || errCode(out) != "confirmation_unavailable" {
		t.Fatalf("confirmation = %d %v", status, out)
	}
	if list := d.requests(); len(list) != 0 {
		t.Fatalf("requests = %v", list)
	}
}

// TestRequestPageShowsOnlyPublicComments: an internal note never reaches the
// requester; a public reply does, and the requester's reply is public and
// moves a waiting request back to open (desk-forms D2, D6).
func TestRequestPageShowsOnlyPublicComments(t *testing.T) {
	d := newDeskEnv(t)
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	_, out := d.submit(d.visitor(stamp, nil))
	_, after, _ := strings.Cut(out["pageLink"].(string), "/t/")
	secret, _, _ := strings.Cut(after, "/")
	task := d.requests()[0]["id"].(string)
	resp, c := d.bob.do("POST", "/api/v1/tasks/"+task+"/comments", map[string]any{"body": "Customer is on the old firmware"})
	d.bob.mustStatus(resp, 201, c)
	d.syncOps(d.bob,
		deskOp("comment", "reply-1", "task_id", task), deskOp("comment", "reply-1", "author_id", d.ids["bob"]),
		deskOp("comment", "reply-1", "body", "Please send a photo of the display"), deskOp("comment", "reply-1", "created_at", time.Now().UnixMilli()),
		deskOp("comment", "reply-1", "visibility", "public"),
		deskOp("task", task, "request_status", "waiting"),
	)
	// The visibility of a stored comment never changes.
	resp, rej := d.bob.do("POST", "/api/v1/sync", map[string]any{"device": "dev-desk", "cursor": 0, "ops": []any{deskOp("comment", c["id"].(string), "visibility", "public")}})
	if resp.StatusCode != 200 || len(rej["rejected"].([]any)) != 1 {
		t.Fatalf("made public later = %d %v", resp.StatusCode, rej)
	}
	resp, raw := d.anon.raw("GET", "/api/v1/pages/"+secret, nil)
	if resp.StatusCode != 200 || bytes.Contains(raw, []byte("old firmware")) || !bytes.Contains(raw, []byte("photo of the display")) {
		t.Fatalf("page = %d %s", resp.StatusCode, raw)
	}
	resp, reply := d.anon.do("POST", "/api/v1/pages/"+secret+"/replies", map[string]any{"name": "Someone else", "body": "Photo attached"})
	d.anon.mustStatus(resp, 201, reply)
	if reply["name"] != "Mara Keller" {
		t.Fatalf("reply = %v", reply)
	}
	resp, list := d.alice.do("GET", "/api/v1/tasks/"+task+"/comments", nil)
	d.alice.mustStatus(resp, 200, list)
	var guest map[string]any
	for _, x := range list["comments"].([]any) {
		if cm := x.(map[string]any); cm["body"] == "Photo attached" {
			guest = cm
		}
	}
	if guest == nil || guest["visibility"] != "public" || guest["guest_name"] != "Mara Keller" {
		t.Fatalf("guest reply = %v", guest)
	}
	resp, got := d.alice.do("GET", "/api/v1/tasks/"+task, nil)
	d.alice.mustStatus(resp, 200, got)
	if got["request_status"] != "open" {
		t.Fatalf("status after the reply = %v", got["request_status"])
	}
}

// TestOrdinaryTaskPageUnchanged: a page of a task outside a desk still shows
// every comment written after publishing, whatever its visibility.
func TestOrdinaryTaskPageUnchanged(t *testing.T) {
	se := newShareEnv(t)
	secret, _ := publishPage(t, se.alice, se.task, map[string]any{"rights": "reply"})
	resp, c := se.alice.do("POST", "/api/v1/tasks/"+se.task+"/comments", map[string]any{"body": "Bought oat milk"})
	se.alice.mustStatus(resp, 201, c)
	anon := newClientAt(se.alice, "10.9.0.3")
	resp, raw := anon.raw("GET", "/api/v1/pages/"+secret, nil)
	if resp.StatusCode != 200 || !bytes.Contains(raw, []byte("Bought oat milk")) || bytes.Contains(raw, []byte(`"request"`)) {
		t.Fatalf("page = %d %s", resp.StatusCode, raw)
	}
}

func TestRequestReopenOps(t *testing.T) {
	now := time.UnixMilli(1_800_000_000_000)
	day := int64(24 * time.Hour / time.Millisecond)
	for name, c := range map[string]struct {
		status string
		done   int64
		ops    int
	}{
		"waiting":          {"waiting", 0, 1},
		"resolved recent":  {"resolved", now.UnixMilli() - 3*day, 3},
		"resolved old":     {"resolved", now.UnixMilli() - 15*day, 0},
		"resolved by hand": {"resolved", 0, 1},
		"new":              {"new", 0, 0},
		"closed":           {"closed", 0, 0},
	} {
		task := map[string]json.RawMessage{"id": mustJSON("t1"), "request_status": mustJSON(c.status), "completed_at": json.RawMessage("null")}
		if c.done > 0 {
			task["completed_at"] = mustJSON(c.done)
		}
		if got := requestReopenOps(task, now, 1, "page:p1"); len(got) != c.ops {
			t.Fatalf("%s: %d ops, want %d", name, len(got), c.ops)
		}
	}
}

// TestDeskRefusedWithEncryption: a desk can't live in an encrypted account, and
// a form link of a creator who turns encryption on stops answering (D7).
func TestDeskRefusedWithEncryption(t *testing.T) {
	d := newDeskEnv(t)
	d.load()
	resp, out := d.alice.do("PUT", "/api/v1/encryption/keys", keyRecord(1, 7))
	d.alice.mustStatus(resp, 201, out)
	if resp, out := d.anon.do("GET", "/api/v1/forms/"+d.token, nil); resp.StatusCode != 404 || errCode(out) != "form_invalid" {
		t.Fatalf("encrypted creator = %d %v", resp.StatusCode, out)
	}
	resp, out = d.alice.do("PATCH", "/api/v1/projects/"+d.project, map[string]any{"desk": true})
	if resp.StatusCode != 409 || errCode(out) != "desk_unavailable" || !strings.Contains(out["error"].(map[string]any)["message"].(string), "end-to-end encryption") {
		t.Fatalf("desk on = %d %v", resp.StatusCode, out)
	}
	if resp, out := d.alice.do("POST", "/api/v1/forms/"+d.form+"/link", nil); resp.StatusCode != 409 || errCode(out) != "desk_unavailable" {
		t.Fatalf("link = %d %v", resp.StatusCode, out)
	}
	// Devices cannot forge a form's writes.
	resp, out = d.alice.do("POST", "/api/v1/sync", map[string]any{"device": "form:" + d.form, "cursor": 0, "ops": []any{}})
	if resp.StatusCode != 400 || errCode(out) != "invalid_op" {
		t.Fatalf("forged device = %d %v", resp.StatusCode, out)
	}
}

// submitRequest submits the visitor's request and returns its task id and the
// secret of its page.
func (d *deskEnv) submitRequest() (string, string) {
	d.anon.t.Helper()
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	status, out := d.submit(d.visitor(stamp, nil))
	if status != 201 {
		d.anon.t.Fatalf("submit = %d %v", status, out)
	}
	_, after, _ := strings.Cut(out["pageLink"].(string), "/t/")
	secret, _, _ := strings.Cut(after, "/")
	return d.requests()[0]["id"].(string), secret
}

// TestRequestPageStaysARequestPage: what makes a page a request page is the
// page, not the task's live state. Clearing the requester never reveals the
// team's internal notes, subtasks or links (desk-forms D6, fail closed).
func TestRequestPageStaysARequestPage(t *testing.T) {
	d := newDeskEnv(t)
	task, secret := d.submitRequest()
	now := time.Now().UnixMilli()
	resp, c := d.bob.do("POST", "/api/v1/tasks/"+task+"/comments", map[string]any{"body": "Customer is on the old firmware"})
	d.bob.mustStatus(resp, 201, c)
	d.syncOps(d.bob,
		deskOp("task", "sub-internal", "project_id", d.project), deskOp("task", "sub-internal", "parent_id", task),
		deskOp("task", "sub-internal", "title", "Order a spare fuser"), deskOp("task", "sub-internal", "created_at", now),
		deskOp("attachment", "att-internal", "task_id", task), deskOp("attachment", "att-internal", "name", "Supplier sheet"),
		deskOp("attachment", "att-internal", "url", "https://intranet.example/supplier"), deskOp("attachment", "att-internal", "created_at", now),
		deskOp("attachment", "att-internal", "author_id", d.ids["bob"]),
		deskOp("task", task, "requester", nil),
	)
	resp, got := d.alice.do("GET", "/api/v1/tasks/"+task, nil)
	d.alice.mustStatus(resp, 200, got)
	if got["requester"] != nil {
		t.Fatalf("requester not cleared: %v", got["requester"])
	}
	resp, raw := d.anon.raw("GET", "/api/v1/pages/"+secret, nil)
	for _, internal := range []string{"old firmware", "spare fuser", "intranet.example"} {
		if resp.StatusCode == 200 && bytes.Contains(raw, []byte(internal)) {
			t.Fatalf("page shows %q: %s", internal, raw)
		}
	}
	// A reply still lands as a public comment.
	resp, reply := d.anon.do("POST", "/api/v1/pages/"+secret+"/replies", map[string]any{"name": "Mara", "body": "Any news?"})
	d.anon.mustStatus(resp, 201, reply)
	resp, list := d.alice.do("GET", "/api/v1/tasks/"+task+"/comments", nil)
	d.alice.mustStatus(resp, 200, list)
	for _, x := range list["comments"].([]any) {
		if cm := x.(map[string]any); cm["body"] == "Any news?" && cm["visibility"] != "public" {
			t.Fatalf("reply = %v", cm)
		}
	}
}

// TestFormLinkAudit: creating, replacing and revoking a form's link are audit
// events with ids only, never the secret (desk-forms D4, audit-log).
func TestFormLinkAudit(t *testing.T) {
	d := newDeskEnv(t)
	p := "/api/v1/forms/" + d.form + "/link"
	resp, out := d.alice.do("POST", p, nil)
	d.alice.mustStatus(resp, 201, out)
	resp, out = d.alice.do("DELETE", p, nil)
	d.alice.mustStatus(resp, 204, out)
	count := func(name string) int {
		var n int
		if err := d.alice.db.QueryRow(`SELECT COUNT(*) FROM audit_events WHERE name = ? AND actor_id = ? AND details LIKE '%form_link_id%'
			AND details LIKE '%`+d.form+`%' AND details NOT LIKE '%otf_%'`, name, d.ids["alice"]).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	// Two links created; the first revoked by its replacement, the second by hand.
	if c, r := count("form_link.created"), count("form_link.revoked"); c != 2 || r != 2 {
		t.Fatalf("created %d, revoked %d", c, r)
	}
}

// TestEditorCannotRepointAForm: an editor can't change where a published form
// sends visitors, who may embed it, what its requests start with or whether
// visitors may upload files; the owner can (desk-forms D4).
func TestEditorCannotRepointAForm(t *testing.T) {
	d := newDeskEnv(t)
	ops := []any{
		deskOp("form", d.form, "redirect_url", "https://phish.example/login"),
		deskOp("form", d.form, "origins", []string{"https://phish.example"}),
		deskOp("form", d.form, "presets", map[string]any{"billable": false}),
		deskOp("form", d.form, "attachments", true),
	}
	resp, out := d.bob.do("POST", "/api/v1/sync", map[string]any{"device": "dev-desk", "cursor": 0, "ops": ops})
	d.bob.mustStatus(resp, 200, out)
	if rej, _ := out["rejected"].([]any); len(rej) != len(ops) {
		t.Fatalf("editor's ops rejected = %v", rej)
	}
	if strings.Contains(redirectURL(d.formEntity()), "phish") {
		t.Fatal("editor changed the redirect")
	}
	d.syncOps(d.alice, deskOp("form", d.form, "redirect_url", "https://example.ch/thanks"))
	if redirectURL(d.formEntity()) != "https://example.ch/thanks" {
		t.Fatal("owner could not change the redirect")
	}
	// Editors still edit the rest of the form.
	d.syncOps(d.bob, deskOp("form", d.form, "confirmation", "Thanks!"))
}

func (d *deskEnv) formEntity() opsync.Entity {
	d.alice.t.Helper()
	f, err := d.alice.sync.Get(context.Background(), d.ids["alice"], "form", d.form)
	if err != nil {
		d.alice.t.Fatal(err)
	}
	return f
}

// TestRequesterNameFitsAReply: the form takes the name a page reply can carry
// (40 characters), so every requester can answer on their request page.
func TestRequesterNameFitsAReply(t *testing.T) {
	d := newDeskEnv(t)
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	long := strings.Repeat("n", 41)
	if status, out := d.submit(d.visitor(stamp, map[string]string{"name": long})); status != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("41 characters = %d %v", status, out)
	}
	name := strings.Repeat("é", 40)
	status, out := d.submit(d.visitor(stamp, map[string]string{"name": name}))
	if status != 201 {
		t.Fatalf("40 characters = %d %v", status, out)
	}
	_, after, _ := strings.Cut(out["pageLink"].(string), "/t/")
	secret, _, _ := strings.Cut(after, "/")
	resp, reply := d.anon.do("POST", "/api/v1/pages/"+secret+"/replies", map[string]any{"body": "Still broken"})
	d.anon.mustStatus(resp, 201, reply)
	if reply["name"] != name {
		t.Fatalf("reply = %v", reply)
	}
}

// TestFormOneAddressCannotBlockTheForm: the per-link limit is far above the
// per-address one, so an address that spends its own limit leaves the form
// open to everyone else (desk-forms D5).
func TestFormOneAddressCannotBlockTheForm(t *testing.T) {
	d := newDeskEnv(t)
	flood := newClientAt(d.alice, "10.9.2.1")
	refused := false
	for range 130 {
		resp, _ := flood.do("GET", "/api/v1/forms/"+d.token, nil)
		refused = refused || resp.StatusCode == 429
	}
	if !refused {
		t.Fatal("one address was never limited")
	}
	d.anon = newClientAt(d.alice, "10.9.2.2")
	d.load()
}

// TestFormDailyCapCountsOnlyRequests: the daily cap of a form counts the
// requests it created, never refused, expired or bot submissions (D5).
func TestFormDailyCapCountsOnlyRequests(t *testing.T) {
	d := newDeskEnv(t)
	for i := range formDailyCap + 5 {
		c := newClientAt(d.alice, "10.9.3."+strconv.Itoa(i/formSubmitsPerHour))
		resp, raw := c.raw("POST", "/api/v1/forms/"+d.token+"/submit", []byte("name=x&email=x%40example.com&stamp=1.forged"),
			"Content-Type", "application/x-www-form-urlencoded")
		if resp.StatusCode != 400 {
			t.Fatalf("forged %d = %d %s", i, resp.StatusCode, raw)
		}
	}
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	for i := range formDailyCap {
		d.anon = newClientAt(d.alice, "10.9.4."+strconv.Itoa(i/formSubmitsPerHour))
		if status, out := d.submit(d.visitor(stamp, nil)); status != 201 {
			t.Fatalf("request %d = %d %v", i, status, out)
		}
	}
	d.anon = newClientAt(d.alice, "10.9.5.1")
	if status, out := d.submit(d.visitor(stamp, nil)); status != 429 || errCode(out) != "rate_limited" {
		t.Fatalf("over the cap = %d %v", status, out)
	}
	if n := len(d.requests()); n != formDailyCap {
		t.Fatalf("requests = %d", n)
	}
}

// TestFormDailyCapHoldsUnderConcurrency: submissions sent at once can't
// overrun the daily cap, because each reserves its slot before it is checked
// and gives it back only when no request is made (D5).
func TestFormDailyCapHoldsUnderConcurrency(t *testing.T) {
	d := newDeskEnv(t)
	const left, senders = 20, 100
	for range formDailyCap - left {
		d.alice.server.forms.daily.hit(d.form)
	}
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	body := []byte(d.visitor(stamp, nil).Encode())
	statuses := make(chan int, senders)
	start := make(chan struct{})
	var wg sync.WaitGroup
	for i := range senders {
		wg.Go(func() {
			req, _ := http.NewRequest("POST", d.alice.srv.URL+"/api/v1/forms/"+d.token+"/submit", bytes.NewReader(body))
			req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
			req.Header.Set("X-Forwarded-For", "10.9.6."+strconv.Itoa(i))
			<-start
			resp, err := http.DefaultClient.Do(req)
			if err != nil {
				statuses <- 0
				return
			}
			_, _ = io.Copy(io.Discard, resp.Body)
			resp.Body.Close()
			statuses <- resp.StatusCode
		})
	}
	close(start)
	wg.Wait()
	close(statuses)
	count := map[int]int{}
	for s := range statuses {
		count[s]++
	}
	d.alice.server.background.Wait()
	if count[201] != left || count[429] != senders-left || len(d.requests()) != left {
		t.Fatalf("statuses = %v, requests = %d, want %d created", count, len(d.requests()), left)
	}
}
