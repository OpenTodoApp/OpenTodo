package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestAgentAccountRoutes(t *testing.T) {
	e := ownerEnv(t)
	other, _ := e.joinAs("other@example.com")
	anon := newClientAt(e, "10.9.9.9")

	// Unauthenticated request -> 401.
	anon.expect("GET", "/api/v1/agents", nil, http.StatusUnauthorized, "unauthorized")

	// Empty name -> 400.
	e.expect("POST", "/api/v1/agents", map[string]any{"name": ""}, http.StatusBadRequest, "invalid_input")

	// Create agent account.
	created := e.expect("POST", "/api/v1/agents", map[string]any{"name": "Chore manager"}, http.StatusCreated, "")
	id, _ := created["id"].(string)
	kind, _ := created["kind"].(string)
	if id == "" || kind != "agent" {
		t.Fatalf("unexpected created agent: %+v", created)
	}

	// Another human cannot rename it -> 404.
	other.expect("PATCH", "/api/v1/agents/"+id, map[string]any{"name": "Hijack"}, http.StatusNotFound, "not_found")

	// Mint token with wrong scope -> 400.
	e.expect("POST", "/api/v1/agents/"+id+"/tokens", map[string]any{"name": "bad", "scope": "full"}, http.StatusBadRequest, "invalid_input")

	// Mint valid agent token.
	tokRes := e.expect("POST", "/api/v1/agents/"+id+"/tokens", map[string]any{"name": "Runner"}, http.StatusCreated, "")
	secret, _ := tokRes["secret"].(string)
	if secret == "" {
		t.Fatalf("expected secret in response: %+v", tokRes)
	}

	// Agent token cannot call /api/v1/agents -> 403 insufficient_scope.
	req, _ := http.NewRequest("GET", "/api/v1/agents", nil)
	req.Header.Set("Authorization", "Bearer "+secret)
	rec := httptest.NewRecorder()
	e.handler.ServeHTTP(rec, req)
	if rec.Code != http.StatusForbidden {
		t.Fatalf("agent token GET /api/v1/agents = %d, want 403", rec.Code)
	}

	// Disable, reactivate, and delete agent.
	e.expect("POST", "/api/v1/agents/"+id+"/disable", nil, http.StatusOK, "")
	e.expect("POST", "/api/v1/agents/"+id+"/reactivate", nil, http.StatusOK, "")
	e.expect("DELETE", "/api/v1/agents/"+id, nil, http.StatusNoContent, "")
}
