package httpapi

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/oidc"
	"github.com/OpenTodoApp/opentodo/internal/oidc/oidctest"
	"github.com/OpenTodoApp/opentodo/internal/webauthn"
	"github.com/OpenTodoApp/opentodo/internal/webauthn/testauth"
)

// credential-freshness: adding a way to sign in (a passkey, an authenticator
// app, a linked provider identity) needs a recent sign-in, and adding one never
// makes a stale session fresh.

func TestAddingCredentialsNeedsRecentSignIn(t *testing.T) {
	m := newMFAEnv(t)
	m.clock.advance(FreshWindow + time.Second)
	for _, r := range []struct{ method, path string }{
		{"POST", "/api/v1/passkeys/register/options"},
		{"POST", "/api/v1/passkeys/register"},
		{"POST", "/api/v1/mfa/totp/enroll"},
		{"POST", "/api/v1/mfa/totp/confirm"},
	} {
		resp, out := m.do(r.method, r.path, map[string]any{"code": "000000", "name": "x"})
		if resp.StatusCode != 403 || errCode(out) != "reauth_required" {
			t.Fatalf("%s %s on a stale session = %d %v", r.method, r.path, resp.StatusCode, out)
		}
	}
	if n := countRows(t, m, "SELECT COUNT(*) FROM mfa_totp"); n != 0 {
		t.Fatalf("a stale enrol stored a secret (%d rows)", n)
	}
	// After re-authenticating, both ceremonies work.
	resp, out := m.do("POST", "/api/v1/auth/reauth", map[string]string{"password": "correct horse battery"})
	m.mustStatus(resp, 200, out)
	resp, out = m.registerPasskey(testauth.New(t, webauthn.AlgES256), "Phone")
	m.mustStatus(resp, 201, out)
	m.enrol(m.env)
}

func TestConfirmingTOTPDoesNotGrantFreshness(t *testing.T) {
	m := newMFAEnv(t)
	// Signed in at t0; enrolment confirmed just before the window ends.
	resp, out := m.do("POST", "/api/v1/mfa/totp/enroll", map[string]any{})
	m.mustStatus(resp, 200, out)
	secret := out["secret"].(string)
	m.clock.advance(FreshWindow - time.Minute)
	resp, out = m.do("POST", "/api/v1/mfa/totp/confirm", map[string]string{"code": m.code(secret)})
	m.mustStatus(resp, 200, out)
	// Two minutes later the sign-in is older than the window: enrolling did
	// not renew it, so a sensitive route asks again.
	m.clock.advance(2 * time.Minute)
	resp, out = m.do("POST", "/api/v1/tokens", map[string]string{"name": "after enrol"})
	if resp.StatusCode != 403 || errCode(out) != "reauth_required" {
		t.Fatalf("token after enrolment = %d %v, want reauth_required", resp.StatusCode, out)
	}
	// The second factor is still recorded as satisfied for the session.
	var mfaAt *int64
	if err := m.db.QueryRow(`SELECT a.mfa_at FROM session_auth a JOIN sessions s ON s.token_hash = a.token_hash
		ORDER BY s.created_at DESC LIMIT 1`).Scan(&mfaAt); err != nil || mfaAt == nil {
		t.Fatalf("mfa_at after confirm = %v %v", mfaAt, err)
	}
}

func TestOIDCLinkNeedsRecentSignIn(t *testing.T) {
	o := newOIDCEnv(t, false)
	o.configure(nil)
	o.idp.SetUser(oidctest.User{Subject: "owner-sub", Email: "", EmailVerified: false})

	// A stale session cannot link a new identity, and is not made fresh.
	o.clock.advance(FreshWindow + time.Second)
	resp := raw(o.env, o.authorize(o.env), "Accept", "text/html")
	if location(resp) != "/settings/account/security?error=reauth_required" {
		t.Fatalf("stale link = %d %q", resp.StatusCode, location(resp))
	}
	_, out := o.do("GET", "/api/v1/me/identities", nil)
	if n := len(out["identities"].([]any)); n != 0 {
		t.Fatalf("identities after a stale link = %d", n)
	}
	resp2, out := o.do("POST", "/api/v1/tokens", map[string]string{"name": "x"})
	if resp2.StatusCode != 403 || errCode(out) != "reauth_required" {
		t.Fatalf("token after refused link = %d %v", resp2.StatusCode, out)
	}

	// After re-authenticating the link succeeds; it does not renew freshness.
	r, out := o.do("POST", "/api/v1/auth/reauth", map[string]string{"password": "correct horse battery"})
	o.mustStatus(r, 200, out)
	o.clock.advance(FreshWindow - time.Minute)
	if resp = o.ssoLogin(o.env); location(resp) != "/settings/account/security?linked=1" {
		t.Fatalf("fresh link = %q", location(resp))
	}
	o.clock.advance(2 * time.Minute)
	r, out = o.do("POST", "/api/v1/tokens", map[string]string{"name": "x"})
	if r.StatusCode != 403 || errCode(out) != "reauth_required" {
		t.Fatalf("token after a new link = %d %v, want reauth_required", r.StatusCode, out)
	}

	// Confirming an identity the account already has re-authenticates a stale
	// session (provider-only accounts rely on it).
	if resp = o.ssoLogin(o.env); resp.StatusCode != http.StatusSeeOther || location(resp) != "/settings/account/security?reauthenticated=1" {
		t.Fatalf("re-confirm = %d %q", resp.StatusCode, location(resp))
	}
	r, out = o.do("POST", "/api/v1/tokens", map[string]string{"name": "x"})
	o.mustStatus(r, 201, out)
}

// sso-reauth-resume: a provider re-authentication started from a Settings page
// goes back to that page, so the action there resumes. The return target is
// only a Settings path of this app, and it never stands in for the fresh proof.
func TestOIDCReauthReturnsToStartingPage(t *testing.T) {
	o := newOIDCEnv(t, false)
	o.configure(nil)
	o.idp.SetUser(oidctest.User{Subject: "owner-sub", Email: "", EmailVerified: false})
	const tokens = "/settings/integrations/tokens"
	start := "?mode=link&return=" + url.QueryEscape(tokens)

	// A stale session whose identity is not linked yet stays stale, and the
	// refusal goes back to Security, whatever the return target.
	o.clock.advance(FreshWindow + time.Second)
	if resp := raw(o.env, o.authorizeWith(o.env, start), "Accept", "text/html"); location(resp) != "/settings/account/security?error=reauth_required" {
		t.Fatalf("stale link with a return target = %q", location(resp))
	}
	if r, out := o.do("POST", "/api/v1/tokens", map[string]string{"name": "x"}); r.StatusCode != 403 || errCode(out) != "reauth_required" {
		t.Fatalf("token after a refused link = %d %v", r.StatusCode, out)
	}
	r, out := o.do("POST", "/api/v1/auth/reauth", map[string]string{"password": "correct horse battery"})
	o.mustStatus(r, 200, out)
	if resp := raw(o.env, o.authorizeWith(o.env, start)); location(resp) != "/settings/account/security?linked=1" {
		t.Fatalf("a new link with a return target = %q", location(resp))
	}

	// Confirming the linked identity from the tokens page goes back there,
	// and the repeated request passes the server's own freshness check.
	o.clock.advance(FreshWindow + time.Second)
	if resp := raw(o.env, o.authorizeWith(o.env, start)); resp.StatusCode != http.StatusSeeOther || location(resp) != tokens+"?reauthenticated=1" {
		t.Fatalf("re-authentication from the tokens page = %d %q", resp.StatusCode, location(resp))
	}
	r, out = o.do("POST", "/api/v1/tokens", map[string]string{"name": "x"})
	o.mustStatus(r, 201, out)

	// No lasting bypass: once the window has passed the route asks again.
	o.clock.advance(FreshWindow + time.Second)
	if r, out := o.do("POST", "/api/v1/tokens", map[string]string{"name": "y"}); r.StatusCode != 403 || errCode(out) != "reauth_required" {
		t.Fatalf("token after the window = %d %v", r.StatusCode, out)
	}

	// Anything but a Settings path of this app falls back to Security.
	for i, bad := range []string{
		"https://evil.example/settings/integrations/tokens", "//evil.example/settings/x", "/\\evil.example",
		"/settings/../api/v1/tokens", "/settings/integrations/tokens?next=//evil.example", "/settings/Integrations",
		"/settings", "/settings/a/b/c", "/api/v1/tokens", "/", "javascript:alert(1)", "/settings/integrations/tokens/",
		"/settings/%2e%2e/x", "/settings/integrations\r\nLocation: //evil.example",
	} {
		// The same browser from another address, so the sign-in rate limit is not hit.
		c := *o.env
		c.ip = fmt.Sprintf("203.0.113.%d", 100+i)
		if resp := raw(&c, o.authorizeWith(&c, "?mode=link&return="+url.QueryEscape(bad))); location(resp) != "/settings/account/security?reauthenticated=1" {
			t.Fatalf("return %q = %q", bad, location(resp))
		}
	}
}

func TestReauthReturn(t *testing.T) {
	for in, want := range map[string]string{
		"/settings/integrations/tokens": "/settings/integrations/tokens",
		"/settings/account":             "/settings/account",
		"/settings/data/backups-2":      "/settings/data/backups-2",
		"":                              securityPage,
		"//evil.example":                securityPage,
		"/settings//evil.example":       securityPage,
		"/settings/-x":                  securityPage,
		"/settings/a.b":                 securityPage,
		"/settings/a b":                 securityPage,
	} {
		if got := reauthReturn(in); got != want {
			t.Errorf("reauthReturn(%q) = %q, want %q", in, got, want)
		}
	}
}

// flowReturn is the return target the start response kept in its signed flow
// cookie (the payload is base64url JSON before the signature).
func flowReturn(t *testing.T, resp *http.Response) string {
	t.Helper()
	for _, ck := range resp.Cookies() {
		if ck.Name != oidcStateCookie {
			continue
		}
		payload, _, _ := strings.Cut(ck.Value, ".")
		raw, err := base64.RawURLEncoding.DecodeString(payload)
		if err != nil {
			t.Fatal(err)
		}
		var f oidc.FlowState
		if err := json.Unmarshal(raw, &f); err != nil {
			t.Fatal(err)
		}
		return f.Return
	}
	t.Fatalf("start = %d without a flow cookie", resp.StatusCode)
	return ""
}

// sso-reauth-resume: only a browser link flow (a session, no app parameters)
// keeps the return target; a sign-in and the app's flow ignore it.
func TestOIDCStartKeepsReturnOnlyForBrowserLink(t *testing.T) {
	o := newOIDCEnv(t, false)
	o.configure(nil)
	ret := "&return=" + url.QueryEscape("/settings/integrations/tokens")
	start := o.srv.URL + "/api/v1/auth/oidc/start?mode=link"
	if got := flowReturn(t, raw(o.env, start+ret)); got != "/settings/integrations/tokens" {
		t.Fatalf("signed-in link flow kept %q", got)
	}
	anon := o.client("203.0.113.60")
	if got := flowReturn(t, raw(anon, start+ret)); got != "" {
		t.Fatalf("anonymous start kept %q", got)
	}
	p := newAppPKCE("app-state-return")
	for i, c := range []*env{o.env, anon} {
		q := url.Values{"app_challenge": {p.challenge}, "app_state": {p.state}, "app_mode": {"link"}, "return": {"/settings/integrations/tokens"}}
		if got := flowReturn(t, raw(c, o.srv.URL+"/api/v1/auth/oidc/start?"+q.Encode())); got != "" {
			t.Fatalf("app flow %d kept %q", i, got)
		}
	}
}
