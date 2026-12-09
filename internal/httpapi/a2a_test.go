package httpapi

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"
)

// TestA2ARoutes covers the A2A connection routes: the owner switch gates
// connecting, another person's agent reads as missing, a bad card is refused,
// and removing a connection that does not exist is a 404.
func TestA2ARoutes(t *testing.T) {
	e := ownerEnv(t)
	other, _ := e.joinAs("other@example.com")

	created := e.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")
	id, _ := created["id"].(string)
	if id == "" {
		t.Fatalf("no agent id in %+v", created)
	}
	base := "/api/v1/agents/" + id + "/a2a"

	// The switch is off by default: connecting is refused, reading shows no connection.
	e.expect("PUT", base, map[string]any{"card_url": "https://agent.example/card", "token": "t"}, http.StatusNotFound, "a2a_disabled")
	if v := e.expect("GET", base, nil, http.StatusOK, ""); v["connected"] != false {
		t.Fatalf("GET before any connection = %+v", v)
	}

	// Another person's agent account reads as missing.
	other.expect("GET", base, nil, http.StatusNotFound, "not_found")
	other.expect("DELETE", base, nil, http.StatusNotFound, "not_found")

	// Turn the switch on, then the card checks apply.
	if resp, out := e.do("PUT", "/api/v1/settings/a2a", map[string]any{"enabled": true}); resp.StatusCode != http.StatusOK {
		t.Fatalf("switch on: %d %+v", resp.StatusCode, out)
	}
	e.expect("PUT", base, map[string]any{"card_url": "ftp://agent.example/card", "token": "t"}, http.StatusBadRequest, "invalid_input")
	// Loopback is a private target: refused unless the owner allows private targets.
	e.expect("PUT", base, map[string]any{"card_url": "http://127.0.0.1:9/card", "token": "t"}, http.StatusBadRequest, "invalid_input")
	e.expect("PUT", base, map[string]any{"card_url": "https://agent.example/card", "token": ""}, http.StatusBadRequest, "invalid_input")

	// Nothing to remove yet.
	e.expect("DELETE", base, nil, http.StatusNotFound, "not_found")
}

// Spec "Credentials": the connection view says whether a credential is set, and never
// carries the credential or a field that could hold one.
func TestA2AViewNeverCarriesTheCredential(t *testing.T) {
	e := ownerEnv(t)
	created := e.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")
	id, _ := created["id"].(string)
	base := "/api/v1/agents/" + id + "/a2a"
	if _, err := e.db.Exec(`INSERT INTO a2a_connections(agent_user_id,card_url,endpoint_url,credential_set,enabled,created_at)
		VALUES(?,?,?,1,1,1)`, id, "https://agent.example/card", "https://agent.example/a2a/v1"); err != nil {
		t.Fatal(err)
	}
	v := e.expect("GET", base, nil, http.StatusOK, "")
	if v["credential_set"] != true {
		t.Fatalf("credential_set = %v, want true", v["credential_set"])
	}
	raw, _ := json.Marshal(v)
	for k := range v {
		if l := strings.ToLower(k); strings.Contains(l, "token") || strings.Contains(l, "secret") || strings.Contains(l, "password") {
			t.Fatalf("the connection view carries %q: %s", k, raw)
		}
	}
}
