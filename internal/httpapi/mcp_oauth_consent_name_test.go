package httpapi

import (
	"encoding/json"
	"strings"
	"testing"
)

// A self-registered client chooses its own name, and anyone may register one
// for a shared platform address. The consent screen, the connected apps and
// the access token's name therefore show the platform its verified redirect
// belongs to, and the claimed name only as quoted text on the consent screen
// (oauth-self-registered-consent).
func TestMCPOAuthSelfRegisteredNameIsNotTheIdentity(t *testing.T) {
	e := ownerEnv(t)
	e.enableMCP(true)
	const claimed = "OpenTodo Official Backup"
	resp, out := e.do("POST", mcpRegisterPath, map[string]any{"client_name": claimed, "redirect_uris": []string{googleRedirect}}, "X-Forwarded-For", "203.0.113.90")
	e.mustStatus(resp, 201, out)
	id, _ := out["client_id"].(string)
	secret, _ := out["client_secret"].(string)

	authorize, _ := oauthAuthorizeURL(t, id)
	query := strings.SplitN(authorize, "?", 2)[1]
	r, info := e.do("GET", mcpConsentPath+"?"+query, nil)
	e.mustStatus(r, 200, info)
	client, _ := info["client"].(map[string]any)
	if client["name"] != "Gemini" || client["claimedName"] != claimed || client["dynamic"] != true {
		t.Fatalf("consent info names the registrant's choice: %v", client)
	}

	e.connectOAuth(id, secret)
	for _, a := range e.connectedApps() {
		if a["clientName"] != "Gemini" {
			t.Fatalf("connected app named %v", a["clientName"])
		}
	}
	r, tokens := e.do("GET", "/api/v1/tokens", nil)
	e.mustStatus(r, 200, tokens)
	if raw, _ := json.Marshal(tokens); strings.Contains(string(raw), claimed) {
		t.Fatalf("an access token carries the claimed name: %v", tokens)
	}

	// An owner's client keeps the name the owner gave it, with nothing quoted.
	own, _ := e.createOAuthClient("Team assistant", "read")
	authorize, _ = oauthAuthorizeURL(t, own)
	r, info = e.do("GET", mcpConsentPath+"?"+strings.SplitN(authorize, "?", 2)[1], nil)
	e.mustStatus(r, 200, info)
	client, _ = info["client"].(map[string]any)
	if client["name"] != "Team assistant" || client["claimedName"] != "" {
		t.Fatalf("owner's client: %v", client)
	}
}
