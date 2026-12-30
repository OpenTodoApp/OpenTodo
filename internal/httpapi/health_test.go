package httpapi

import (
	"net/http"
	"strings"
	"testing"
)

// TestHealthRouteAlias (OpenSpec health-route-alias): GET /api/v1/health answers
// exactly what /healthz answers, to anyone, so a client can check a server whose
// reverse proxy reserves /healthz (Pomerium, Cloud Run). The version is empty
// without a session or token (hide-version-before-sign-in).
func TestHealthRouteAlias(t *testing.T) {
	e := newEnv(t, false)
	_, want := e.do("GET", "/healthz", nil)
	if want["status"] != "ok" || want["version"] != "" {
		t.Fatalf("/healthz = %v", want)
	}
	// Anonymous, signed in and with a read token: the same answer, no account data.
	check := func(who string, c *env, version string, headers ...string) {
		t.Helper()
		for _, path := range []string{"/healthz", "/api/v1/health"} {
			resp, out := c.do("GET", path, nil, headers...)
			c.mustStatus(resp, http.StatusOK, out)
			if ct := resp.Header.Get("Content-Type"); !strings.HasPrefix(ct, "application/json") {
				t.Fatalf("%s: Content-Type %q", who, ct)
			}
			if len(out) != 5 || out["status"] != "ok" || out["version"] != version || out["app_sign_in"] != true || out["app_sso"] != true || out["device_sign_in"] != false {
				t.Fatalf("%s: %s = %v, want version %q", who, path, out, version)
			}
		}
	}
	check("anonymous", e, "")
	e.register("owner@example.com")
	check("session", e, "test")
	check("read token", e.bearerClient(), "test", bearer(e.token("read"))...)
	check("revoked token", e.bearerClient(), "", bearer("ot_not_a_token")...)
	// Only GET is the health check.
	if resp, out := e.do("POST", "/api/v1/health", nil); resp.StatusCode == http.StatusOK {
		t.Fatalf("POST /api/v1/health: %d %v", resp.StatusCode, out)
	}
}

// TestHealthRouteAliasUnhealthy: with the database gone both routes answer 503.
func TestHealthRouteAliasUnhealthy(t *testing.T) {
	e := newEnv(t, false)
	_ = e.db.Close()
	for _, path := range []string{"/healthz", "/api/v1/health"} {
		resp, out := e.do("GET", path, nil)
		e.mustStatus(resp, http.StatusServiceUnavailable, out)
		if errObj, _ := out["error"].(map[string]any); errObj["code"] != "unhealthy" {
			t.Fatalf("%s: %v", path, out)
		}
	}
}

// TestAuthStatusVersionAfterSignIn (hide-version-before-sign-in): the sign-in
// page's status read carries an empty version; a signed-in one the server's.
func TestAuthStatusVersionAfterSignIn(t *testing.T) {
	e := newEnv(t, false)
	_, out := e.do("GET", "/api/v1/auth/status", nil)
	if v, ok := out["version"]; !ok || v != "" {
		t.Fatalf("anonymous auth/status version = %v (present %v)", v, ok)
	}
	e.register("owner@example.com")
	if _, out := e.do("GET", "/api/v1/auth/status", nil); out["version"] != "test" {
		t.Fatalf("signed-in auth/status version = %v", out["version"])
	}
}
