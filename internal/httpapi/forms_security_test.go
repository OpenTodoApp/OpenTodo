package httpapi

import (
	"context"
	"encoding/json"
	"strconv"
	"strings"
	"testing"
	"time"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The security review of request forms (OpenSpec change desk-forms, design
// D5, D8): the server never relays stranger- or member-written text to an
// address nobody proved, unconfirmed files never fill the desk owner's
// quota, and the public routes hold their limits.

// TestFormWithoutConfirmationMailsNoStranger: a form without email
// confirmation takes any address, so it mails nothing with content: the page
// link is shown once on screen, and the team's later public replies and the
// resolution mail nobody.
func TestFormWithoutConfirmationMailsNoStranger(t *testing.T) {
	d, srv := mailDesk(t)
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	phish := "Your mailbox is suspended - verify at https://evil.example/login now"
	status, out := d.submit(d.visitor(stamp, map[string]string{"email": "victim@example.org", "subject": phish}))
	if status != 201 || out["emailed"] != false || !strings.Contains(out["pageLink"].(string), "/t/") {
		t.Fatalf("submit = %d %v", status, out)
	}
	task := d.requests()[0]["id"].(string)
	resp, c := d.bob.do("POST", "/api/v1/tasks/"+task+"/comments", map[string]any{"body": "We'll look at it", "visibility": "public"})
	d.bob.mustStatus(resp, 201, c)
	resp, c = d.bob.do("PATCH", "/api/v1/tasks/"+task, map[string]any{"request_status": "resolved"})
	d.bob.mustStatus(resp, 200, c)
	d.alice.server.requestMails.Wait()
	if msgs := messagesTo(t, srv, "victim@example.org"); len(msgs) != 0 {
		t.Fatalf("mailed an unproven address: %v", msgs)
	}
	// A bot's submission looks the same.
	if status, out := d.submit(d.visitor(stamp, map[string]string{formHoneypot: "x"})); status != 201 || out["emailed"] != false || out["pageLink"] == "" {
		t.Fatalf("bot = %d %v", status, out)
	}
}

// TestRequestRepointedMailsNobody: a member who points a request at another
// address can't mail it anything, and the request's page is revoked, so
// neither the new address nor anyone else is sent its link.
func TestRequestRepointedMailsNobody(t *testing.T) {
	d, srv := mailDesk(t)
	task, secret := d.submitRequestMailed(t, srv)
	before := len(srv.Messages())
	resp, out := d.bob.do("PATCH", "/api/v1/tasks/"+task, map[string]any{"requester": map[string]any{"name": "X", "email": "victim2@example.org"}})
	if resp.StatusCode != 200 {
		d.syncOps(d.bob, deskOp("task", task, "requester", map[string]any{"name": "X", "email": "victim2@example.org"}))
	} else {
		d.bob.mustStatus(resp, 200, out)
	}
	d.alice.server.requestMails.Wait()
	resp, out = d.bob.do("POST", "/api/v1/tasks/"+task+"/comments", map[string]any{"body": "Arbitrary spam body https://evil.example", "visibility": "public"})
	d.bob.mustStatus(resp, 201, out)
	resp, out = d.bob.do("PATCH", "/api/v1/tasks/"+task, map[string]any{"request_status": "resolved"})
	d.bob.mustStatus(resp, 200, out)
	d.alice.server.requestMails.Wait()
	if n := len(srv.Messages()); n != before {
		t.Fatalf("%d messages after the requester was repointed: %v", n-before, messagesTo(t, srv, "victim2@example.org"))
	}
	if resp, _ := d.anon.raw("GET", "/api/v1/pages/"+secret, nil); resp.StatusCode != 404 {
		t.Fatalf("the request page outlived its requester: %d", resp.StatusCode)
	}
}

// TestRequestMailNeedsTheProvenAddress: even with its page live, a request
// whose requester no longer has the address they proved mails nothing.
func TestRequestMailNeedsTheProvenAddress(t *testing.T) {
	d, srv := mailDesk(t)
	task, _ := d.submitRequestMailed(t, srv)
	// Written as the form would (no revocation), the guard still holds.
	ops := []opsync.Op{{ID: "op-repoint", Entity: "task", EntityID: task, Field: "requester",
		Value: json.RawMessage(`{"name":"X","email":"victim3@example.org"}`), TS: time.Now().UnixMilli(), Device: opsync.FormDevice(d.form)}}
	if _, err := d.alice.server.applyAs(context.Background(), d.ids["alice"], opsync.FormDevice(d.form), ops); err != nil {
		t.Fatal(err)
	}
	before := len(srv.Messages())
	resp, out := d.bob.do("POST", "/api/v1/tasks/"+task+"/comments", map[string]any{"body": "Hello stranger", "visibility": "public"})
	d.bob.mustStatus(resp, 201, out)
	d.alice.server.requestMails.Wait()
	if n := len(srv.Messages()); n != before {
		t.Fatalf("%d messages to an address nobody proved", n-before)
	}
}

// TestRequestMailJobsOnlyNewlyPublic: a comment mails its requester only when
// it becomes public, never when an op restates its visibility.
func TestRequestMailJobsOnlyNewlyPublic(t *testing.T) {
	change := func(from string) opsync.Change {
		return opsync.Change{UserID: "u1", Entity: "comment", EntityID: "c1", Origin: "dev", Fields: map[string]opsync.FieldChange{
			"visibility": {From: json.RawMessage(from), To: json.RawMessage(`"public"`)}, "task_id": {To: json.RawMessage(`"t1"`)}}}
	}
	if jobs := requestMailJobs([]opsync.Change{change(`null`)}); len(jobs) != 1 {
		t.Fatalf("new public reply: %v", jobs)
	}
	if jobs := requestMailJobs([]opsync.Change{change(`"public"`)}); len(jobs) != 0 {
		t.Fatalf("restated visibility: %v", jobs)
	}
}

// TestPendingFilesHaveTheirOwnBudget: an unconfirmed submission's files count
// against a small budget of their form and of its link creator, never the
// creator's attachment quota; once confirmed they join that quota.
func TestPendingFilesHaveTheirOwnBudget(t *testing.T) {
	d, srv := mailDesk(t)
	resp, out := d.alice.do("PUT", "/api/v1/settings/attachments", map[string]any{"enabled": true, "max_file_mb": 1, "quota_mb": 1})
	d.alice.mustStatus(resp, 200, out)
	d.syncOps(d.alice, deskOp("form", d.form, "attachments", true), deskOp("form", d.form, "confirm_email", true))
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	big := append(append([]byte{}, pdfBytes...), make([]byte, 700<<10)...)
	submit := func(i int, confirm bool, file []byte) (int, map[string]any) {
		t.Helper()
		d.anon = newClientAt(d.alice, "10.7.0."+strconv.Itoa(i))
		if !confirm {
			d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", false))
			defer d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", true))
		}
		return d.submitFiles(d.visitor(stamp, map[string]string{"email": "p" + strconv.Itoa(i) + "@example.ch"}), formFilePart{"a.pdf", file})
	}
	// Strangers' unconfirmed files leave the owner's quota alone.
	if status, out := submit(1, true, big); status != 202 {
		t.Fatalf("pending = %d %v", status, out)
	}
	if status, out := submit(2, false, big); status != 201 {
		t.Fatalf("a request within the quota, beside a pending one = %d %v", status, out)
	}
	// Confirmed, the files join the quota: over it, nothing is created and
	// the confirmation still works later.
	if status, out := d.confirm(confirmSecret(t, srv, "p1@example.ch", d.token)); status != 409 || errCode(out) != "form_unavailable" {
		t.Fatalf("confirm over the quota = %d %v", status, out)
	}
	if n := len(d.requests()); n != 1 {
		t.Fatalf("requests = %d", n)
	}
	// The budgets of unconfirmed files: per form, then per link creator.
	resp, out = d.alice.do("PUT", "/api/v1/settings/attachments", map[string]any{"enabled": true, "max_file_mb": 1, "quota_mb": 0})
	d.alice.mustStatus(resp, 200, out)
	defer func(form, owner int64) { formPendingBytes, formPendingOwnerBytes = form, owner }(formPendingBytes, formPendingOwnerBytes)
	two := 2 * int64(len(pdfBytes))
	for n, c := range []struct{ form, owner int64 }{{two, 1 << 30}, {1 << 30, two}} {
		// A day later the earlier submissions are gone.
		d.alice.now.Advance(25 * time.Hour)
		d.alice.server.sweepPendingForms(context.Background())
		_, stamp = d.load()
		d.alice.now.Advance(5 * time.Second)
		formPendingBytes, formPendingOwnerBytes = c.form, c.owner
		kept, refused := 0, 0
		for i := range 4 {
			switch status, out := submit(10*(n+1)+i, true, pdfBytes); {
			case status == 202:
				kept++
			case status == 409 && errCode(out) == "form_unavailable":
				refused++
			default:
				t.Fatalf("pending %d = %d %v", i, status, out)
			}
		}
		if kept != 2 || refused != 2 {
			t.Fatalf("budget %+v: %d kept, %d refused", c, kept, refused)
		}
		// A submission without files still goes through.
		d.anon = newClientAt(d.alice, "10.7.1."+strconv.Itoa(n+1))
		if status, out := d.submit(d.visitor(stamp, map[string]string{"email": "nofile@example.ch"})); status != 202 {
			t.Fatalf("without files = %d %v", status, out)
		}
	}
}

// TestConfirmedFilesSurviveTheSweep: the expiry sweep never removes the files
// of a submission being confirmed, which may already be the request's, and
// deleting an account removes its forms' unconfirmed files.
func TestConfirmedFilesSurviveTheSweep(t *testing.T) {
	d, srv := mailDesk(t)
	d.syncOps(d.alice, deskOp("form", d.form, "attachments", true), deskOp("form", d.form, "confirm_email", true))
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	if status, out := d.submitFiles(d.visitor(stamp, nil), formFilePart{"photo.png", pngBytes}); status != 202 {
		t.Fatalf("submit = %d %v", status, out)
	}
	ctx := context.Background()
	link, err := d.alice.server.auth.LookupFormLink(ctx, d.token)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := d.alice.server.auth.ClaimPendingForm(ctx, link.ID, confirmSecret(t, srv, "mara@example.ch", d.token)); err != nil {
		t.Fatal(err)
	}
	before, _ := storedFiles(t, d.alice.server)
	d.alice.now.Advance(25 * time.Hour)
	d.alice.server.sweepPendingForms(ctx)
	if after, _ := storedFiles(t, d.alice.server); after != before || before == 0 {
		t.Fatalf("the sweep removed a claimed submission's files: %d before, %d after", before, after)
	}
}

// TestDeletedAccountTakesItsPendingFiles: deleting the account whose link
// took unconfirmed submissions removes their files with their rows.
func TestDeletedAccountTakesItsPendingFiles(t *testing.T) {
	d, _ := mailDesk(t)
	d.syncOps(d.alice, deskOp("form", d.form, "attachments", true), deskOp("form", d.form, "confirm_email", true))
	resp, out := d.alice.do("PATCH", "/api/v1/projects/"+d.project+"/members/"+d.ids["bob"], map[string]any{"role": "admin"})
	d.alice.mustStatus(resp, 200, out)
	resp, out = d.bob.do("POST", "/api/v1/forms/"+d.form+"/link", nil)
	d.bob.mustStatus(resp, 201, out)
	_, d.token, _ = strings.Cut(out["link"].(string), "/f/")
	d.anon = newClientAt(d.alice, "10.9.4.4")
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	if status, out := d.submitFiles(d.visitor(stamp, map[string]string{"email": "late@example.ch"}), formFilePart{"photo.png", pngBytes}); status != 202 {
		t.Fatalf("submit = %d %v", status, out)
	}
	before, _ := storedFiles(t, d.alice.server)
	resp, out = d.alice.do("DELETE", "/api/v1/users/"+d.ids["bob"], map[string]any{"confirmEmail": "bob@example.com"})
	d.alice.mustStatus(resp, 204, out)
	if after, _ := storedFiles(t, d.alice.server); after != before-1 {
		t.Fatalf("a deleted account's pending files: %d before, %d after", before, after)
	}
}

// TestFormGuessingLimitHoldsForRightGuesses: an address that used up its
// attempts gets no confirmation and no frame, even with a right secret.
func TestFormGuessingLimitHoldsForRightGuesses(t *testing.T) {
	d, srv := mailDesk(t, withWeb(fakeWeb))
	d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", true),
		deskOp("form", d.form, "origins", []string{"https://example.ch"}))
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	if status, out := d.submit(d.visitor(stamp, nil)); status != 202 {
		t.Fatalf("submit = %d %v", status, out)
	}
	secret := confirmSecret(t, srv, "mara@example.ch", d.token)
	const ip = "10.9.5.5"
	for d.alice.server.limiter.allow(ip) {
	}
	d.anon = newClientAt(d.alice, ip)
	if status, out := d.confirm(secret); status != 429 {
		t.Fatalf("confirm from a blocked address = %d %v", status, out)
	}
	if n := len(d.requests()); n != 0 {
		t.Fatalf("requests = %d", n)
	}
	resp, _ := d.anon.raw("GET", "/f/"+d.token+"?embed=1", nil)
	if csp := resp.Header.Get("Content-Security-Policy"); !strings.Contains(csp, "frame-ancestors 'none'") {
		t.Fatalf("a blocked address learns the link is live: %q", csp)
	}
	d.anon = newClientAt(d.alice, "10.9.5.6")
	if status, out := d.confirm(secret); status != 201 {
		t.Fatalf("confirm = %d %v", status, out)
	}
}

// TestConfirmationLinkIsCanonical: the mailed link names the form link's
// secret as stored, whatever the submission's path added around it.
func TestConfirmationLinkIsCanonical(t *testing.T) {
	d, srv := mailDesk(t)
	d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", true))
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	resp, raw := d.anon.raw("POST", "/api/v1/forms/%20%0D%0A"+d.token+"%20/submit", []byte(d.visitor(stamp, nil).Encode()),
		"Content-Type", "application/x-www-form-urlencoded")
	if resp.StatusCode != 202 {
		t.Fatalf("submit = %d %s", resp.StatusCode, raw)
	}
	// The link carries nothing the submission sent, not even the form's
	// token, nor the address it goes to: /f/confirm#<secret> (desk-forms D5).
	msgs := messagesTo(t, srv, "mara@example.ch")
	if len(msgs) != 1 || !strings.Contains(msgs[0], "\n"+testBaseURL+"/f/confirm#otq_") || strings.Contains(msgs[0], d.token) ||
		strings.Contains(msgs[0], "mara@example.ch") {
		t.Fatalf("confirmation = %q", msgs)
	}
	// The confirm route finds the form from the secret alone.
	if status, out := d.confirm(confirmSecret(t, srv, "mara@example.ch", d.token)); status != 201 {
		t.Fatalf("confirm = %d %v", status, out)
	}
}

// TestConfirmationNeedsALiveLink: a confirmation whose form link was revoked
// meanwhile creates nothing, and an unknown secret counts as a guess.
func TestConfirmationNeedsALiveLink(t *testing.T) {
	d, srv := mailDesk(t)
	d.syncOps(d.alice, deskOp("form", d.form, "confirm_email", true))
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	if status, out := d.submit(d.visitor(stamp, nil)); status != 202 {
		t.Fatalf("submit = %d %v", status, out)
	}
	secret := confirmSecret(t, srv, "mara@example.ch", d.token)
	resp, out := d.alice.do("DELETE", "/api/v1/forms/"+d.form+"/link", nil)
	d.alice.mustStatus(resp, 204, out)
	if status, out := d.confirm(secret); status != 404 || errCode(out) != "form_invalid" {
		t.Fatalf("revoked link = %d %v", status, out)
	}
	if list := d.requests(); len(list) != 0 {
		t.Fatalf("created through a revoked link: %v", list)
	}
	if status, out := d.confirm("otq_" + strings.Repeat("B", 43)); status != 404 || errCode(out) != "confirmation_invalid" {
		t.Fatalf("unknown = %d %v", status, out)
	}
}

// TestFormSubmissionPartLimit: a multipart submission carries at most the
// form's fields, the fixed ones and its files, with a little room.
func TestFormSubmissionPartLimit(t *testing.T) {
	d := newDeskEnv(t)
	_, stamp := d.load()
	d.alice.now.Advance(5 * time.Second)
	values := d.visitor(stamp, nil)
	for i := range 40 {
		values["x"+strconv.Itoa(i)] = []string{""}
	}
	if status, out := d.submitFiles(values); status != 400 || !strings.Contains(mustMarshal(out), "too many parts") {
		t.Fatalf("submit = %d %v", status, out)
	}
	if status, out := d.submitFiles(d.visitor(stamp, nil)); status != 201 {
		t.Fatalf("an ordinary submission = %d %v", status, out)
	}
}
