package httpapi

import (
	"errors"
	"net/http"
	"sort"

	"github.com/OpenTodoApp/opentodo/internal/auth"
)

// Agent accounts (OpenSpec change `agent-accounts`): human-owned, non-interactive
// agent accounts and their `agent`-scoped API tokens.
func (s *Server) registerAgentAccountRoutes(mux *routes) {
	mux.handle("GET /api/v1/agents", signedIn.FullTokens(), s.handleListAgents)
	mux.handle("POST /api/v1/agents", signedIn.FullTokens().DemoDenied(), s.handleCreateAgent)
	mux.handle("PATCH /api/v1/agents/{id}", signedIn.FullTokens().DemoDenied(), s.handleRenameAgent)
	mux.handle("POST /api/v1/agents/{id}/disable", signedIn.FullTokens().DemoDenied(), s.handleDisableAgent)
	mux.handle("POST /api/v1/agents/{id}/reactivate", signedIn.FullTokens().DemoDenied(), s.handleReactivateAgent)
	mux.handle("DELETE /api/v1/agents/{id}", signedIn.FullTokens().DemoDenied(), s.handleDeleteAgent)
	mux.handle("GET /api/v1/agents/{id}/projects", signedIn.FullTokens(), s.handleListAgentProjects)
	mux.handle("GET /api/v1/agents/{id}/tokens", signedIn.FullTokens(), s.handleListAgentTokens)
	mux.handle("POST /api/v1/agents/{id}/tokens", signedIn.FullTokens().DemoDenied(), s.handleCreateAgentToken)
	mux.handle("DELETE /api/v1/agents/{id}/tokens/{tokenId}", signedIn.FullTokens().DemoDenied(), s.handleDeleteAgentToken)
}

func (s *Server) handleListAgents(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	list, err := s.auth.ListAgents(r.Context(), u.ID)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"agents": list})
}

func (s *Server) handleCreateAgent(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	var in struct {
		Name string `json:"name"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	ag, err := s.auth.CreateAgent(r.Context(), u.ID, in.Name)
	switch {
	case errors.Is(err, auth.ErrInvalidAgentName):
		writeError(w, http.StatusBadRequest, "invalid_input", "name: "+err.Error())
		return
	case errors.Is(err, auth.ErrMemberLimit):
		writeError(w, http.StatusForbidden, "member_limit", err.Error())
		return
	case errors.Is(err, auth.ErrAgentAccount):
		writeError(w, http.StatusForbidden, "forbidden", err.Error())
		return
	case err != nil:
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, ag)
}

func (s *Server) handleRenameAgent(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	var in struct {
		Name string `json:"name"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	ag, err := s.auth.RenameAgent(r.Context(), u.ID, r.PathValue("id"), in.Name)
	switch {
	case errors.Is(err, auth.ErrInvalidAgentName):
		writeError(w, http.StatusBadRequest, "invalid_input", "name: "+err.Error())
		return
	case errors.Is(err, auth.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "agent account not found")
		return
	case err != nil:
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, ag)
}

func (s *Server) handleDisableAgent(w http.ResponseWriter, r *http.Request) {
	if s.deviceRefused(w, r) {
		return
	}
	u := userFrom(r.Context())
	ag, err := s.auth.DisableAgent(r.Context(), u.ID, r.PathValue("id"))
	if errors.Is(err, auth.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "agent account not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, ag)
}

func (s *Server) handleReactivateAgent(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	ag, err := s.auth.ReactivateAgent(r.Context(), u.ID, r.PathValue("id"))
	switch {
	case errors.Is(err, auth.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "agent account not found")
		return
	case errors.Is(err, auth.ErrMemberLimit):
		writeError(w, http.StatusForbidden, "member_limit", err.Error())
		return
	case err != nil:
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, ag)
}

func (s *Server) handleDeleteAgent(w http.ResponseWriter, r *http.Request) {
	if s.deviceRefused(w, r) {
		return
	}
	u := userFrom(r.Context())
	notify, err := s.auth.DeleteAgent(r.Context(), u.ID, r.PathValue("id"))
	if errors.Is(err, auth.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "agent account not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	s.sync.NotifyMembership(notify)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListAgentTokens(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	list, err := s.auth.ListAgentTokens(r.Context(), u.ID, r.PathValue("id"))
	if errors.Is(err, auth.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "agent account not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"tokens": list})
}

func (s *Server) handleCreateAgentToken(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	var in struct {
		Name       string   `json:"name"`
		Scope      string   `json:"scope"`
		Workspaces []string `json:"workspaces"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if in.Scope != "" && in.Scope != auth.ScopeAgent {
		writeError(w, http.StatusBadRequest, "invalid_input", "scope: agent account tokens must have scope agent")
		return
	}
	tok, secret, err := s.auth.CreateAgentToken(r.Context(), u.ID, r.PathValue("id"), in.Name, in.Workspaces)
	if errors.Is(err, auth.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "agent account not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"token": tok, "secret": secret})
}

func (s *Server) handleDeleteAgentToken(w http.ResponseWriter, r *http.Request) {
	if s.deviceRefused(w, r) {
		return
	}
	u := userFrom(r.Context())
	err := s.auth.RevokeAgentToken(r.Context(), u.ID, r.PathValue("id"), r.PathValue("tokenId"))
	if errors.Is(err, auth.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "agent account or token not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// handleListAgentProjects answers the projects one of the caller's agent
// accounts is a member of, with its role there: {"projects":[{"id","role"}]}.
// Adding and removing go through the project's members routes.
func (s *Server) handleListAgentProjects(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	owner, err := s.auth.AgentOwnerID(r.Context(), r.PathValue("id"))
	if errors.Is(err, auth.ErrNotFound) || (err == nil && owner != u.ID) {
		writeError(w, http.StatusNotFound, "not_found", "agent account not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	roles, err := s.sync.MemberProjectRoles(r.Context(), r.PathValue("id"))
	if err != nil {
		s.internal(w, err)
		return
	}
	type item struct {
		ID   string `json:"id"`
		Role string `json:"role"`
	}
	out := make([]item, 0, len(roles))
	for id, role := range roles {
		out = append(out, item{ID: id, Role: role})
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	writeJSON(w, http.StatusOK, map[string]any{"projects": out})
}
