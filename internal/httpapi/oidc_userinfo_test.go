package httpapi

import (
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/oidc/oidctest"
)

// TestOIDCUserinfoFillsMinimalIDToken (issue #2494): a provider that serves
// email, email_verified and name only from UserInfo, as Authelia does from
// 4.39, still creates the account on a first sign-in; a UserInfo answer for
// another subject is ignored; without a UserInfo endpoint the sign-in is
// refused as before; a full identity token needs no UserInfo call.
func TestOIDCUserinfoFillsMinimalIDToken(t *testing.T) {
	o := newOIDCEnv(t, true)
	o.configure(nil)
	o.idp.MinimalIDToken = true

	o.idp.SetUser(oidctest.User{Subject: "authelia-1", Email: "new@example.com", EmailVerified: true, Name: "New Person"})
	resp := o.ssoLogin(o.client("203.0.113.70"))
	if location(resp) != "/" || !hasCookie(resp, sessionCookie) {
		t.Fatalf("minimal token sign-in = %d %q", resp.StatusCode, location(resp))
	}
	var name string
	if err := o.db.QueryRow("SELECT name FROM users WHERE email = 'new@example.com'").Scan(&name); err != nil || name != "New Person" {
		t.Fatalf("provisioned account name = %q (%v)", name, err)
	}
	if o.idp.UserinfoRequests != 1 {
		t.Fatalf("userinfo requests = %d, want 1", o.idp.UserinfoRequests)
	}

	// UserInfo for another subject (OIDC Core 5.3.2): nothing is taken from it.
	o.idp.UserinfoSubject = "someone-else"
	o.idp.SetUser(oidctest.User{Subject: "authelia-2", Email: "other@example.com", EmailVerified: true})
	if resp = o.ssoLogin(o.client("203.0.113.71")); location(resp) != "/?error=oidc_email_unverified" || hasCookie(resp, sessionCookie) {
		t.Fatalf("subject mismatch = %q", location(resp))
	}
	o.idp.UserinfoSubject = ""

	// No UserInfo endpoint in discovery (a provider of its own: discovery is cached): refused as before.
	bare := newOIDCEnv(t, true)
	bare.idp.NoUserinfo, bare.idp.MinimalIDToken = true, true
	bare.configure(nil)
	bare.idp.SetUser(oidctest.User{Subject: "authelia-4", Email: "noendpoint@example.com", EmailVerified: true})
	if resp = bare.ssoLogin(bare.client("203.0.113.74")); location(resp) != "/?error=oidc_email_unverified" {
		t.Fatalf("no endpoint = %q", location(resp))
	}

	// UserInfo says the email is not verified: refused as before.
	o.idp.SetUser(oidctest.User{Subject: "authelia-3", Email: "unverified@example.com", EmailVerified: false})
	if resp = o.ssoLogin(o.client("203.0.113.72")); location(resp) != "/?error=oidc_email_unverified" {
		t.Fatalf("unverified from userinfo = %q", location(resp))
	}

	// A full identity token needs no UserInfo call.
	o.idp.MinimalIDToken = false
	before := o.idp.UserinfoRequests
	o.idp.SetUser(oidctest.User{Subject: "full-1", Email: "full@example.com", EmailVerified: true})
	if resp = o.ssoLogin(o.client("203.0.113.73")); location(resp) != "/" {
		t.Fatalf("full token sign-in = %q", location(resp))
	}
	if o.idp.UserinfoRequests != before {
		t.Fatalf("a full identity token called userinfo")
	}
}
