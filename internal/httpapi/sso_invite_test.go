package httpapi

import (
	"net/http"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/mail/smtptest"
	"github.com/OpenTodoApp/opentodo/internal/oidc/oidctest"
)

// ssoLoginBehindBase runs the sign-on flow on a server whose public base URL
// is not the test server's: the provider sends the browser back to the base
// URL, and the callback is replayed on the test server.
func (o *oidcEnv) ssoLoginBehindBase(c *env, base string) *http.Response {
	o.t.Helper()
	resp := raw(c, o.srv.URL+"/api/v1/auth/oidc/start")
	if resp.StatusCode != http.StatusFound {
		o.t.Fatalf("start = %d", resp.StatusCode)
	}
	idpResp, err := o.idp.HTTPClient().Get(location(resp))
	if err != nil {
		o.t.Fatal(err)
	}
	idpResp.Body.Close()
	back := location(idpResp)
	if !strings.HasPrefix(back, base+oidcCallbackPath+"?") {
		o.t.Fatalf("provider redirects to %q", back)
	}
	return raw(c, o.srv.URL+strings.TrimPrefix(back, base))
}

// #2174: an account single sign-on created from an address nobody confirmed
// (Synology SSO Server sends no email_verified) confirms that address by a
// mailed link, though it cannot change it; sharing with it then reaches it in
// Settings, in its notifications and by email, also when the first share
// before its address was confirmed left a placeholder.
func TestSSOAccountConfirmsAddressAndGetsInvitation(t *testing.T) {
	srv := smtptest.New(t, smtptest.Options{User: "todo", Pass: "hunter2"})
	o := newOIDCEnvWith(t, false, withTestMail(srv), withBaseURL(testBaseURL))
	o.configureMail(srv)
	o.configure(map[string]any{"allowProvision": true, "trustMissingEmailVerified": true})
	o.idp.MutateClaims = func(c map[string]any) { delete(c, "email_verified") }
	o.idp.SetUser(oidctest.User{Subject: "syn-1", Email: "nas@example.com", Name: "NAS user"})
	member := o.client("203.0.113.11")
	if resp := o.ssoLoginBehindBase(member, testBaseURL); location(resp) != "/" || !hasCookie(resp, sessionCookie) {
		t.Fatalf("sign-on = %q", location(resp))
	}
	resp, out := member.do("GET", "/api/v1/me/profile", nil)
	member.mustStatus(resp, 200, out)
	if out["emailManagedBy"] == nil || out["emailVerified"] != false || out["emailByLink"] != true {
		t.Fatalf("profile = %v", out)
	}

	// Shared while the address is unconfirmed: a placeholder, nothing reaches it.
	resp, out = o.do("POST", "/api/v1/projects", map[string]any{"name": "Plans"})
	o.mustStatus(resp, 201, out)
	project := "/api/v1/projects/" + out["id"].(string)
	resp, out = o.do("POST", project+"/members", map[string]any{"email": "nas@example.com", "role": "editor"})
	o.mustStatus(resp, 202, out)
	o.server.background.Wait()
	if got := myInvitations(member); len(got) != 0 {
		t.Fatalf("unconfirmed account sees invitations: %v", got)
	}
	for _, m := range srv.Messages() {
		if m.To[0] == "nas@example.com" {
			t.Fatal("mail went to the unconfirmed address")
		}
	}

	// Most of a day later the person confirms it's them through the provider
	// again (the change needs a recent sign-in) and confirms the address; the
	// invitation keeps the placeholder's expiry.
	o.clock.advance(20 * time.Hour)
	if resp := o.ssoLoginBehindBase(member, testBaseURL); location(resp) != "/settings/account/security?reauthenticated=1" {
		t.Fatalf("second sign-on = %q", location(resp))
	}

	// The provider manages the address: no change, but a confirmation link.
	resp, out = member.do("POST", "/api/v1/me/email", map[string]string{"email": "other@example.com"})
	if resp.StatusCode != 403 || errCode(out) != "forbidden" {
		t.Fatalf("change of a managed address = %d %v", resp.StatusCode, out)
	}
	before := len(srv.Messages())
	resp, out = member.do("POST", "/api/v1/me/email", map[string]string{"email": "NAS@example.com"})
	member.mustStatus(resp, 200, out)
	if out["pendingEmail"] != "nas@example.com" {
		t.Fatalf("confirmation request = %v", out)
	}
	msgs := srv.Messages()[before:]
	if len(msgs) != 1 || msgs[0].To[0] != "nas@example.com" {
		t.Fatalf("messages = %+v", msgs)
	}
	link := regexp.MustCompile(`https?://\S+/confirm-email/(\S+)`).FindStringSubmatch(mailBody(t, msgs[0]))
	if link == nil {
		t.Fatalf("no link in %q", mailBody(t, msgs[0]))
	}
	resp, out = member.do("POST", "/api/v1/me/email/confirm", map[string]string{"token": link[1]})
	member.mustStatus(resp, 200, out)
	if out["emailVerified"] != true || out["user"].(map[string]any)["email"] != "nas@example.com" {
		t.Fatalf("confirmed = %v", out)
	}
	// Confirmed: a second request is refused as for any confirmed address.
	resp, out = member.do("POST", "/api/v1/me/email", map[string]string{"email": "nas@example.com"})
	if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
		t.Fatalf("confirmed again = %d %v", resp.StatusCode, out)
	}

	// Shared again: the placeholder becomes its invitation, announced in the
	// app and by email, with the same answer as before.
	before = len(srv.Messages())
	resp, out = o.do("POST", project+"/members", map[string]any{"email": "nas@example.com", "role": "editor"})
	o.mustStatus(resp, 202, out)
	if len(out) != 1 || out["pending"] != true {
		t.Fatalf("answer = %v", out)
	}
	o.server.background.Wait()
	mine := myInvitations(member)
	if len(mine) != 1 || mine[0]["targetName"] != "Plans" || mine[0]["role"] != "editor" {
		t.Fatalf("invitations = %v", mine)
	}
	resp, out = member.do("GET", "/api/v1/notifications", nil)
	member.mustStatus(resp, 200, out)
	ns := out["notifications"].([]any)
	if len(ns) != 1 || out["unread"].(float64) != 1 || ns[0].(map[string]any)["kind"] != "member_invitation" {
		t.Fatalf("notifications = %v", out)
	}
	msgs = srv.Messages()[before:]
	if len(msgs) != 1 || msgs[0].To[0] != "nas@example.com" || !strings.Contains(mailBody(t, msgs[0]), testBaseURL+"/settings/account/invitations") {
		t.Fatalf("invitation messages = %+v", msgs)
	}
	// The email states the time left (14 days less 20 hours), not a fresh 14 days.
	if body := mailBody(t, msgs[0]); !strings.Contains(body, "13 days") || strings.Contains(body, "14 days") {
		t.Fatalf("invitation expiry in %q", body)
	}
	// The audit names the account for the invitation it now has.
	if n := o.auditCount("name = 'member_invitation.created' AND target_id = ? AND details LIKE ?", member.userID(), "%"+mine[0]["id"].(string)+"%"); n != 1 {
		t.Fatalf("created events naming the account = %d", n)
	}
	// Asking a third time only refreshes: no second notification or email.
	resp, out = o.do("POST", project+"/members", map[string]any{"email": "nas@example.com", "role": "viewer"})
	o.mustStatus(resp, 202, out)
	o.server.background.Wait()
	if len(srv.Messages()) != before+1 {
		t.Fatal("a refresh sent another email")
	}
	resp, out = member.do("GET", "/api/v1/notifications", nil)
	member.mustStatus(resp, 200, out)
	if len(out["notifications"].([]any)) != 1 {
		t.Fatalf("a refresh notified again: %v", out)
	}
}
