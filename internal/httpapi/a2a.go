package httpapi

import (
	"errors"
	"net/http"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/a2a"
	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/auth"
	ob "github.com/OpenTodoApp/opentodo/internal/outbound"
)

// A2A delegation (OpenSpec change `a2a-dispatch`): an agent account's connection
// to a remote A2A v1.0 agent. One owner switch, off by default, governs
// connecting and every delegation. Removing a connection stays possible while
// the switch is off, so an owner can always stop what was set up.
func (s *Server) registerA2ARoutes(mux *routes) {
	s.switchRoutes(mux, "/api/v1/settings/a2a", switchRoute{sw: s.a2aOn,
		get: signedIn.DemoDenied(), put: ownerOnly("manage the A2A setting").DemoDenied()})
	mux.handle("GET /api/v1/agents/{id}/a2a", signedIn.FullTokens(), s.handleGetA2A)
	mux.handle("PUT /api/v1/agents/{id}/a2a", signedIn.FullTokens().Recent().DemoDenied(), s.a2aGate(s.handlePutA2A))
	mux.handle("DELETE /api/v1/agents/{id}/a2a", signedIn.FullTokens().Recent().DemoDenied(), s.handleDeleteA2A)
}

// a2aGate answers 404 a2a_disabled while the owner switch is off.
func (s *Server) a2aGate(next http.HandlerFunc) http.HandlerFunc {
	return switchGate(s.a2aOn, "a2a_disabled", "the server owner has not enabled A2A delegation")(next)
}

// a2aView is a connection as the API shows it: never the credential.
type a2aView struct {
	Connected       bool   `json:"connected"`
	CardURL         string `json:"card_url,omitempty"`
	EndpointURL     string `json:"endpoint_url,omitempty"`
	Enabled         bool   `json:"enabled"`
	CredentialSet   bool   `json:"credential_set"`
	LastOKAt        int64  `json:"last_ok_at,omitempty"`
	LastError       string `json:"last_error,omitempty"`
	OpenDelegations int    `json:"open_delegations"`
}

func (s *Server) a2aViewOf(r *http.Request, agentID string) (a2aView, error) {
	c, err := s.a2aWorker.Store.Connection(r.Context(), agentID)
	if err != nil || c == nil {
		return a2aView{}, err
	}
	open, err := s.a2aWorker.Store.OpenForAgent(r.Context(), agentID)
	if err != nil {
		return a2aView{}, err
	}
	return a2aView{Connected: true, CardURL: c.CardURL, EndpointURL: c.EndpointURL, Enabled: c.Enabled,
		CredentialSet: c.CredentialSet, LastOKAt: c.LastOKAt, LastError: c.LastError, OpenDelegations: len(open)}, nil
}

// ownedAgent answers 404 unless the caller owns the agent account.
func (s *Server) ownedAgent(w http.ResponseWriter, r *http.Request) (string, bool) {
	u := userFrom(r.Context())
	id := r.PathValue("id")
	_, err := s.auth.OwnedAgent(r.Context(), u.ID, id)
	if errors.Is(err, auth.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "agent account not found")
		return "", false
	}
	if err != nil {
		s.internal(w, err)
		return "", false
	}
	return id, true
}

func (s *Server) handleGetA2A(w http.ResponseWriter, r *http.Request) {
	id, ok := s.ownedAgent(w, r)
	if !ok {
		return
	}
	v, err := s.a2aViewOf(r, id)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, v)
}

func (s *Server) handlePutA2A(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	id, ok := s.ownedAgent(w, r)
	if !ok {
		return
	}
	var in struct {
		CardURL string  `json:"card_url"`
		Token   *string `json:"token"`
		// Enabled pauses or resumes the connection; off cancels the open delegations.
		Enabled *bool `json:"enabled"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if in.Token != nil && len(*in.Token) > maxIssueToken {
		writeError(w, http.StatusBadRequest, "invalid_input", "token: too long")
		return
	}
	ctx := r.Context()
	prev, err := s.a2aWorker.Store.Connection(ctx, id)
	if err != nil {
		s.internal(w, err)
		return
	}
	// Pausing or resuming alone keeps the card and the credential as they are, so it
	// does not fetch the card again.
	pauseOnly := prev != nil && in.CardURL == "" && in.Token == nil && in.Enabled != nil
	if !pauseOnly {
		if _, err := s.a2aWorker.Connect(ctx, id, strings.TrimSpace(in.CardURL), in.Token); err != nil {
			switch {
			case errors.Is(err, ob.ErrBadURL), errors.Is(err, ob.ErrPrivateTarget):
				writeError(w, http.StatusBadRequest, "invalid_input", "card_url: "+err.Error())
			case errors.Is(err, a2a.ErrAgentCard):
				writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
			case errors.Is(err, a2a.ErrCredentialRequired):
				writeError(w, http.StatusBadRequest, "invalid_input", "token: "+err.Error())
			default:
				s.internal(w, err)
			}
			return
		}
	}
	if in.Enabled != nil {
		if err := s.a2aWorker.SetEnabled(ctx, id, *in.Enabled); err != nil {
			s.internal(w, err)
			return
		}
	}
	if prev == nil {
		s.audit.Record(ctx, audit.AgentConnectionCreated(u.ID, id))
	} else {
		setting := "card"
		if in.Token != nil {
			setting += ",token"
		}
		if in.Enabled != nil {
			setting += ",enabled"
		}
		s.audit.Record(ctx, audit.AgentConnectionUpdated(u.ID, id, setting))
	}
	v, err := s.a2aViewOf(r, id)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, v)
}

func (s *Server) handleDeleteA2A(w http.ResponseWriter, r *http.Request) {
	u := userFrom(r.Context())
	id, ok := s.ownedAgent(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	c, err := s.a2aWorker.Store.Connection(ctx, id)
	if err != nil {
		s.internal(w, err)
		return
	}
	if c == nil {
		writeError(w, http.StatusNotFound, "not_found", "no A2A connection for this agent account")
		return
	}
	if err := s.a2aWorker.Disconnect(ctx, id); err != nil {
		s.internal(w, err)
		return
	}
	s.audit.Record(ctx, audit.AgentConnectionDeleted(u.ID, id))
	w.WriteHeader(http.StatusNoContent)
}
