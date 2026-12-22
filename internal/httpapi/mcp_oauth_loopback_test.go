package httpapi

import (
	"encoding/json"
	"fmt"
	"net/url"
	"strings"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/mcpoauth"
)

// connectLoopback runs the OAuth flow for a public loopback client using the
// address the app listens on (which may differ from the registered port) and
// sends no client secret.
func (e *env) connectLoopback(id, redirect string) (string, string) {
	e.t.Helper()
	verifier, challenge := pkcePair(e.t)
	authorize := mcpAuthorizePath + "?" + url.Values{
		"response_type": {"code"}, "client_id": {id}, "redirect_uri": {redirect},
		"code_challenge": {challenge}, "code_challenge_method": {"S256"}, "state": {"st"},
	}.Encode()
	location := e.authorizeAndAllow(authorize)
	if !strings.HasPrefix(location, redirect+"?") {
		e.t.Fatalf("authorize answered %s, want %s", location, redirect)
	}
	status, out := e.oauthForm(mcpTokenPath, url.Values{
		"grant_type": {"authorization_code"}, "code": {mustCode(e.t, location)}, "redirect_uri": {redirect},
		"client_id": {id}, "code_verifier": {verifier},
	})
	if status != 200 {
		e.t.Fatalf("exchange via %s: %d %v", redirect, status, out)
	}
	access, _ := out["access_token"].(string)
	refresh, _ := out["refresh_token"].(string)
	return access, refresh
}

// A local app registers a loopback redirect, gets a public client without a
// secret, authorizes on any port, and refreshes and revokes without a secret
// (OpenSpec change mcp-oauth-loopback-redirects).
func TestMCPOAuthLoopbackRegistrationAndFlow(t *testing.T) {
	e := ownerEnv(t)
	e.enableMCP(true)
	// The metadata advertises public clients.
	resp, meta := e.do("GET", "/.well-known/oauth-authorization-server", nil)
	e.mustStatus(resp, 200, meta)
	methods, _ := meta["token_endpoint_auth_methods_supported"].([]any)
	foundNone := false
	for _, m := range methods {
		if m == "none" {
			foundNone = true
		}
	}
	if !foundNone {
		t.Fatalf("metadata does not advertise public clients: %v", meta["token_endpoint_auth_methods_supported"])
	}

	const registered = "http://127.0.0.1:8123/callback"
	resp, out := e.do("POST", mcpRegisterPath, map[string]any{
		"client_name": "Codex", "redirect_uris": []string{registered},
	}, "X-Forwarded-For", "203.0.113.101")
	e.mustStatus(resp, 201, out)
	id, _ := out["client_id"].(string)
	if id == "" || out["scope"] != "read" || out["token_endpoint_auth_method"] != "none" || out["client_name"] != "Codex" {
		t.Fatalf("loopback registration: %v", out)
	}
	if _, hasSecret := out["client_secret"]; hasSecret {
		t.Fatalf("a public loopback client registered with a secret: %v", out)
	}

	// The owner's list shows it as a self-registered client with no secret.
	resp, list := e.do("GET", mcpClientsPath, nil)
	e.mustStatus(resp, 200, list)
	clients, _ := list["clients"].([]any)
	if len(clients) != 1 || clients[0].(map[string]any)["secret_set"] != false {
		t.Fatalf("client list: %v", list["clients"])
	}

	// The app may listen on another ephemeral port at authorize time; the
	// consent screen names it as an app on this computer, never as a platform.
	const used = "http://127.0.0.1:9321/callback"
	_, challenge := pkcePair(t)
	query := url.Values{
		"response_type": {"code"}, "client_id": {id}, "redirect_uri": {used},
		"code_challenge": {challenge}, "code_challenge_method": {"S256"}, "state": {"st"},
	}.Encode()
	resp, info := e.do("GET", mcpConsentPath+"?"+query, nil)
	e.mustStatus(resp, 200, info)
	client, _ := info["client"].(map[string]any)
	if client["name"] != mcpoauth.LocalAppName || client["claimedName"] != "Codex" || client["dynamic"] != true ||
		info["redirectHost"] != "127.0.0.1:9321" {
		t.Fatalf("consent info: %v", info)
	}

	access, refresh := e.connectLoopback(id, used)
	if got := e.mcpPing(access); got != 200 {
		t.Fatalf("MCP with the loopback access token: %d", got)
	}

	// Connected apps and the token carry the local app name, not the claimed one.
	apps := e.connectedApps()
	if len(apps) != 1 || apps[0]["clientName"] != mcpoauth.LocalAppName {
		t.Fatalf("connected apps: %v", apps)
	}
	resp, tokens := e.do("GET", "/api/v1/tokens", nil)
	e.mustStatus(resp, 200, tokens)
	raw, _ := json.Marshal(tokens)
	if !strings.Contains(string(raw), "MCP: "+mcpoauth.LocalAppName) || strings.Contains(string(raw), `"MCP: Codex"`) {
		t.Fatalf("token list: %s", raw)
	}

	// A public client refreshes and revokes by client id alone; its refresh
	// token rotates because it is not a Google connector.
	status, out := e.oauthForm(mcpTokenPath, url.Values{
		"grant_type": {"refresh_token"}, "refresh_token": {refresh}, "client_id": {id},
	})
	if status != 200 {
		t.Fatalf("public refresh: %d %v", status, out)
	}
	nextRefresh, _ := out["refresh_token"].(string)
	nextAccess, _ := out["access_token"].(string)
	if nextRefresh == "" || nextRefresh == refresh || nextAccess == "" || nextAccess == access {
		t.Fatalf("public refresh did not rotate: %v", out)
	}
	if got := e.mcpPing(nextAccess); got != 200 {
		t.Fatalf("refreshed access token: %d", got)
	}
	if got := e.mcpPing(access); got != 401 {
		t.Fatalf("replaced access token: %d", got)
	}
	status, _ = e.oauthForm(mcpRevokePath, url.Values{"token": {nextRefresh}, "client_id": {id}})
	if status != 200 {
		t.Fatalf("public revoke: %d", status)
	}
	status, out = e.oauthForm(mcpTokenPath, url.Values{
		"grant_type": {"refresh_token"}, "refresh_token": {nextRefresh}, "client_id": {id},
	})
	if status != 400 || out["error"] != "invalid_grant" {
		t.Fatalf("refresh after public revoke: %d %v", status, out)
	}

	// An IPv6 loopback client registers and connects on a different port; an
	// omitted name is not treated as a claimed name.
	const v6Registered = "http://[::1]:9200/callback"
	resp, out = e.do("POST", mcpRegisterPath, map[string]any{
		"redirect_uris": []string{v6Registered},
	}, "X-Forwarded-For", "203.0.113.102")
	e.mustStatus(resp, 201, out)
	v6, _ := out["client_id"].(string)
	if v6 == "" || out["client_name"] != mcpoauth.LocalAppName || out["token_endpoint_auth_method"] != "none" {
		t.Fatalf("IPv6 loopback registration: %v", out)
	}
	if _, hasSecret := out["client_secret"]; hasSecret {
		t.Fatalf("IPv6 public client registered with a secret: %v", out)
	}
	v6Access, _ := e.connectLoopback(v6, "http://[::1]:9300/callback")
	if got := e.mcpPing(v6Access); got != 200 {
		t.Fatalf("MCP with the IPv6 loopback access token: %d", got)
	}
}

// Dynamic registration still refuses every non-loopback http address, a
// look-alike host, and a mix of loopback and platform or custom addresses.
func TestMCPOAuthLoopbackRejectsNonLoopbackHTTP(t *testing.T) {
	e := ownerEnv(t)
	e.enableMCP(true)
	bad := [][]string{
		{"http://localhost:8123/callback"},
		{"http://127.0.0.2:8123/callback"},
		{"http://192.168.2.10:8123/callback"},
		{"http://example.com/callback"},
		{"https://127.0.0.1:8123/callback"},
		{"http://[::2]:8123/callback"},
		{"http://127.0.0.1.evil.example:8123/callback"},
		{"http://user@127.0.0.1:8123/callback"},
		{"http://127.0.0.1:8123/callback#frag"},
		{"http://127.0.0.1:99999/callback"},
		{"http://127.0.0.1:8123/callback", claudeRedirect},
		{"http://127.0.0.1:8123/callback", googleRedirect},
		{"http://127.0.0.1:8123/callback", "https://assistant.example/cb"},
	}
	for i, uris := range bad {
		resp, out := e.do("POST", mcpRegisterPath, map[string]any{
			"client_name": "Local", "redirect_uris": uris,
		}, "X-Forwarded-For", fmt.Sprintf("203.0.113.%d", 102+i))
		if resp.StatusCode != 400 || out["error"] != "invalid_redirect_uri" {
			t.Fatalf("%v: %d %v", uris, resp.StatusCode, out)
		}
	}
	resp, list := e.do("GET", mcpClientsPath, nil)
	e.mustStatus(resp, 200, list)
	if clients, _ := list["clients"].([]any); len(clients) != 0 {
		t.Fatalf("a refused redirect created a client: %v", clients)
	}
}

// A loopback redirect is bound to its host literal, path and query; only the
// port is ignored. A code stays bound to the exact redirect address.
func TestMCPOAuthLoopbackRedirectMatching(t *testing.T) {
	e := ownerEnv(t)
	e.enableMCP(true)
	resp, out := e.do("POST", mcpRegisterPath, map[string]any{
		"client_name": "Local", "redirect_uris": []string{"http://127.0.0.1:8123/callback"},
	}, "X-Forwarded-For", "203.0.113.120")
	e.mustStatus(resp, 201, out)
	id, _ := out["client_id"].(string)
	for _, bad := range []string{
		"https://127.0.0.1:9321/callback",
		"http://localhost:9321/callback",
		"http://127.0.0.1.evil.example:9321/callback",
		"http://[::1]:9321/callback",
		"http://127.0.0.1:9321/other",
		"http://127.0.0.1:9321/callback/extra",
		"http://127.0.0.1:9321/callback?x=1",
	} {
		e.authorizeRefused(id, bad)
	}

	// Port-agnostic matching still enforces PKCE: a code issued for one port
	// cannot be exchanged with another redirect address or without a verifier.
	verifier, challenge := pkcePair(t)
	const used = "http://127.0.0.1:9321/callback"
	authorize := mcpAuthorizePath + "?" + url.Values{
		"response_type": {"code"}, "client_id": {id}, "redirect_uri": {used},
		"code_challenge": {challenge}, "code_challenge_method": {"S256"}, "state": {"st"},
	}.Encode()
	code := mustCode(t, e.authorizeAndAllow(authorize))
	status, body := e.oauthForm(mcpTokenPath, url.Values{
		"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {"http://127.0.0.1:9322/callback"},
		"client_id": {id}, "code_verifier": {verifier},
	})
	if status != 400 || body["error"] != "invalid_grant" {
		t.Fatalf("exchange with another port: %d %v", status, body)
	}

	authorize = mcpAuthorizePath + "?" + url.Values{
		"response_type": {"code"}, "client_id": {id}, "redirect_uri": {used},
		"code_challenge": {challenge}, "code_challenge_method": {"S256"}, "state": {"st"},
	}.Encode()
	code = mustCode(t, e.authorizeAndAllow(authorize))
	status, body = e.oauthForm(mcpTokenPath, url.Values{
		"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {used},
		"client_id": {id}, "code_verifier": {"wrong-verifier-0123456789-abcdefghijklmnopqrstuvwxyz"},
	})
	if status != 400 || body["error"] != "invalid_grant" {
		t.Fatalf("public exchange without the right verifier: %d %v", status, body)
	}

	// A confidential client still has to send its secret.
	conf, confSecret := e.createOAuthClient("Gemini", "read")
	confVerifier, confChallenge := pkcePair(t)
	authorize = mcpAuthorizePath + "?" + url.Values{
		"response_type": {"code"}, "client_id": {conf}, "redirect_uri": {googleRedirect},
		"code_challenge": {confChallenge}, "code_challenge_method": {"S256"}, "state": {"st"},
	}.Encode()
	code = mustCode(t, e.authorizeAndAllow(authorize))
	status, body = e.oauthForm(mcpTokenPath, url.Values{
		"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {googleRedirect},
		"client_id": {conf}, "code_verifier": {confVerifier},
	})
	if status != 401 || body["error"] != "invalid_client" {
		t.Fatalf("confidential exchange without a secret: %d %v", status, body)
	}
	status, body = e.oauthForm(mcpTokenPath, url.Values{
		"grant_type": {"authorization_code"}, "code": {code}, "redirect_uri": {googleRedirect},
		"client_id": {conf}, "client_secret": {confSecret}, "code_verifier": {confVerifier},
	})
	if status != 200 {
		t.Fatalf("confidential exchange with its secret: %d %v", status, body)
	}
}

// A local app that claims a connector platform's name is still shown as an app
// on this computer, with the claimed name quoted only.
func TestMCPOAuthLoopbackConsentCannotImpersonatePlatform(t *testing.T) {
	e := ownerEnv(t)
	e.enableMCP(true)
	const registered = "http://127.0.0.1:8123/callback"
	resp, out := e.do("POST", mcpRegisterPath, map[string]any{
		"client_name": "Gemini", "redirect_uris": []string{registered},
	}, "X-Forwarded-For", "203.0.113.130")
	e.mustStatus(resp, 201, out)
	id, _ := out["client_id"].(string)

	const used = "http://127.0.0.1:9321/callback"
	_, challenge := pkcePair(t)
	query := url.Values{
		"response_type": {"code"}, "client_id": {id}, "redirect_uri": {used},
		"code_challenge": {challenge}, "code_challenge_method": {"S256"}, "state": {"st"},
	}.Encode()
	resp, info := e.do("GET", mcpConsentPath+"?"+query, nil)
	e.mustStatus(resp, 200, info)
	client, _ := info["client"].(map[string]any)
	if client["name"] != mcpoauth.LocalAppName || client["claimedName"] != "Gemini" {
		t.Fatalf("consent names the loopback client: %v", info)
	}
	access, _ := e.connectLoopback(id, used)
	if got := e.mcpPing(access); got != 200 {
		t.Fatalf("MCP after consent: %d", got)
	}
	for _, a := range e.connectedApps() {
		if a["clientName"] != mcpoauth.LocalAppName {
			t.Fatalf("connected app: %v", a)
		}
	}
	resp, tokens := e.do("GET", "/api/v1/tokens", nil)
	e.mustStatus(resp, 200, tokens)
	raw, _ := json.Marshal(tokens)
	if strings.Contains(string(raw), "MCP: Gemini") {
		t.Fatalf("the token passes as a known platform: %s", raw)
	}
}
