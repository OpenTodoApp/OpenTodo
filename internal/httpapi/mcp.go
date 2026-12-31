package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/mcp"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// MCP endpoint (OpenSpec changes `mcp-server` and `mcp-write-tools`):
// streamable HTTP in stateless mode, JSON-RPC handled by internal/mcp over the
// agent tool registry (internal/agenttools). Off by default; while disabled the
// path answers 404 before credentials are looked at (design D5). Write tools
// need the owner's switch, the user's switch and an `agent` token, all read on
// every request (mcp-write-tools D3).

// mcpMaxBody caps an MCP request body (spec "Limits and no outbound calls").
const mcpMaxBody = 1 << 20

func (s *Server) registerMCPRoutes(mux *routes) {
	s.agentAccess = agenttools.NewAccess(s.sync.DB())
	s.agentExclusions = agenttools.NewExclusions(s.sync.DB())
	// The agent write limits outlive a restart (persistent-limits D4).
	agentLimits := agenttools.NewLimiter(s.now)
	if st := s.limitStore(); st != nil {
		agentLimits.Attach(st)
	}
	s.agentTools = agenttools.New(s.sync, agenttools.Options{
		Audit: s.audit, Log: s.log, Exclusions: s.agentExclusions, Limits: agentLimits,
		LocalToday: func() string { return localToday(s.now()) }, UserToday: s.seriesToday,
		// Reminders an assistant adds are read in the zone REST uses (agent-tools-complete D2).
		UserZone: s.tzLocation,
		Now:      s.now,
		// find_free_time counts the calendar's events (assistant-time-blocks D1).
		Events: s.freeTimeEvents,
		// A project an AI app creates or moves reaches agents with workspace
		// access (agent-project-access).
		Applied: func(ctx context.Context, uid string, ops []opsync.Op) {
			s.afterProjectOps(ctx, uid, ops)
		},
		// Relative reminders follow a new due date (deadline reminders a new
		// deadline), as for a REST write, and a task that gets a due date gets
		// the person's default reminder (default-reminders D6).
		ExtraOps: func(ctx context.Context, uid string, c agenttools.Change, ts int64, device string) ([]opsync.Op, error) {
			if c.Entity != "task" {
				return nil, nil
			}
			return s.agentReminderOps(ctx, uid, c.EntityID, c.Create, c.Patch, ts, device)
		},
	})
	if s.rules != nil {
		// Routine tools (routines-engine D11): the REST checks and the engine's runs.
		s.agentTools.SetRoutines(routineTools{s})
	}
	// Calendar event tools (calendar-event-edits D8): the PATCH route's own path.
	s.agentTools.SetEventEditor(calendarEventEditor{s})
	// Addresses an assistant writes get their point on the map (agent-locations).
	if s.maps != nil && s.mapRoutes != nil {
		s.agentTools.SetGeocoder(&agentGeocoder{maps: s.maps, allow: s.mapRoutes.Allow, log: s.log, now: s.now})
	}
	s.mcp = mcp.New(s.sync, mcp.Options{Version: s.version, Log: s.log, Tools: s.agentTools, IssuesResource: s.issuesResource})
	// Every method reaches the handler so a disabled endpoint is 404 for all of
	// them and an enabled one can answer 405 for anything but POST.
	mux.handle("/mcp", public("assistants authenticate with a bearer token in the handler").DemoDenied(), s.handleMCP)
	// Status for every signed-in user (the AI assistants section shows it to
	// members too); changing it is owner only.
	mux.handle("GET /api/v1/settings/mcp", signedIn, s.handleGetMCPSettings)
	mux.handle("PUT /api/v1/settings/mcp", ownerOnly("manage the AI assistants (MCP) setting").Credential().DemoDenied(), s.handlePutMCPSettings)
	// The user's own "Allow AI assistants to make changes" switch: sessions and
	// full tokens only, so an assistant can never flip it (mcp-write-tools D3).
	mux.handle("GET /api/v1/me/agent-access", signedIn.FullTokens(), s.handleGetAgentAccess)
	mux.handle("PUT /api/v1/me/agent-access", signedIn.FullTokens().DemoDenied(), s.handlePutAgentAccess)
	s.registerAgentExclusionRoutes(mux)
	// OAuth 2.1 in front of the same endpoint (mcp-oauth), for clients that
	// cannot be handed a pasted token.
	s.registerMCPOAuthRoutes(mux)
}

func (s *Server) handleMCP(w http.ResponseWriter, r *http.Request) {
	if !s.mcpSettings.Enabled(r.Context()) {
		writeError(w, http.StatusNotFound, "not_found", "not found")
		return
	}
	if r.Method != http.MethodPost {
		// No server-initiated SSE stream (GET) and no sessions to end (DELETE):
		// an Apps session id holds no state (mcp-blocks D6).
		w.Header().Set("Allow", http.MethodPost)
		writeError(w, http.StatusMethodNotAllowed, "method_not_allowed", "the MCP endpoint accepts POST only")
		return
	}
	// DNS-rebinding defence required by the MCP transport: a browser-originated
	// request must come from this server's own origin.
	if r.Header.Get("Origin") != "" && !s.originAllowed(r) {
		writeError(w, http.StatusForbidden, "bad_origin", "cross-site request rejected")
		return
	}
	ip := clientIP(r)
	if s.mcpLimiter.blocked(ip) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, try again later")
		return
	}
	// Bearer API tokens only: the session cookie is never consulted, so there is
	// no browser-originated access and nothing to forge (design D2).
	var u *auth.User
	var tok auth.TokenInfo
	if h := r.Header.Get("Authorization"); strings.HasPrefix(h, "Bearer ") {
		var err error
		u, tok, err = s.auth.UserByTokenInfo(r.Context(), strings.TrimSpace(strings.TrimPrefix(h, "Bearer ")))
		if err != nil && !errors.Is(err, auth.ErrNotFound) {
			s.internal(w, err)
			return
		}
	}
	if u == nil {
		s.mcpLimiter.hit(ip)
		// The challenge names the protected-resource document, which is how a
		// client that only speaks OAuth discovers the flow (mcp-oauth D1).
		w.Header().Set("WWW-Authenticate", `Bearer realm="OpenTodo MCP", resource_metadata="`+s.publicOrigin(r)+mcpProtectedResourcePath+`"`)
		writeError(w, http.StatusUnauthorized, "unauthorized", "an API token is required: Authorization: Bearer <token>")
		return
	}
	// A token limited to workspaces reads and writes only there (token-workspaces D4).
	if tok.Workspaces != nil {
		r = r.WithContext(opsync.WithReach(r.Context(), tok.Workspaces))
	}
	if !acceptsJSON(r.Header.Get("Accept")) {
		writeError(w, http.StatusNotAcceptable, "not_acceptable", "responses are application/json; this server opens no event streams")
		return
	}
	if v := r.Header.Get("MCP-Protocol-Version"); v != "" && !mcp.SupportedVersion(v) {
		writeError(w, http.StatusBadRequest, "unsupported_protocol_version", "unsupported MCP-Protocol-Version "+v)
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, mcpMaxBody))
	if err != nil {
		if _, ok := errors.AsType[*http.MaxBytesError](err); ok {
			writeError(w, http.StatusRequestEntityTooLarge, "too_large", "request body exceeds 1 MB")
			return
		}
		writeError(w, http.StatusBadRequest, "bad_request", "could not read the request body")
		return
	}
	caller, err := s.agentCaller(r.Context(), u, tok)
	if err != nil {
		s.internal(w, err)
		return
	}
	// What the client announced (mcp-blocks D6) and whether it is the
	// decrypting bridge (D4): hints that choose the tools offered, never a
	// credential; the bearer token above authorizes the request.
	client := mcp.Client{ProtocolVersion: r.Header.Get("MCP-Protocol-Version"),
		Apps: mcp.AppsSession(r.Header.Get(mcp.SessionHeader)), Decrypting: r.Header.Get(mcp.BridgeHeader) == "decrypt"}
	out, malformed, announced := s.mcp.HandleClient(r.Context(), caller, client, body)
	if announced {
		w.Header().Set(mcp.SessionHeader, mcp.NewAppsSession())
	}
	if out == nil {
		w.WriteHeader(http.StatusAccepted)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if malformed {
		w.WriteHeader(http.StatusBadRequest)
	}
	_, _ = w.Write(out)
}

// acceptsJSON reports whether an Accept header admits an application/json
// answer. An absent header does; one that lists only text/event-stream does not.
func acceptsJSON(h string) bool {
	if strings.TrimSpace(h) == "" {
		return true
	}
	for part := range strings.SplitSeq(h, ",") {
		mt, _, err := mime.ParseMediaType(strings.TrimSpace(part))
		if err != nil {
			continue
		}
		switch mt {
		case "application/json", "application/*", "*/*":
			return true
		}
	}
	return false
}

// agentCaller reads the switches for this request: they are server state,
// consulted on every call so turning one off takes effect at once.
func (s *Server) agentCaller(ctx context.Context, u *auth.User, tok auth.TokenInfo) (agenttools.Caller, error) {
	c := agenttools.Caller{UserID: u.ID, TokenID: tok.ID, TokenName: tok.Name, Scope: tok.Scope,
		OwnerAllowsWrites: s.mcpSettings.WritesEnabled(ctx)}
	switchUserID := u.ID
	if ownerID, err := s.auth.AgentOwnerID(ctx, u.ID); err == nil {
		c.IsAgentAccount = true
		switchUserID = ownerID
	} else if !errors.Is(err, auth.ErrNotFound) {
		return c, err
	}
	grants, err := s.agentAccess.Grants(ctx, switchUserID)
	if err != nil {
		return c, err
	}
	c.UserAllowsWrites, c.UserAllowsPeople = grants.Writes, grants.People && s.agentTools.PeopleOn(ctx, switchUserID)
	c.Instructions = grants.Instructions
	if c.Encrypted, err = s.keys().Enabled(ctx, switchUserID); err != nil {
		return c, err
	}
	return c, s.relayCaller(ctx, &c)
}

func (s *Server) mcpStatus(r *http.Request) map[string]any {
	return map[string]any{"enabled": s.mcpSettings.Enabled(r.Context()), "writes_enabled": s.mcpSettings.WritesEnabled(r.Context()),
		"endpoint": s.publicOrigin(r) + "/mcp"}
}

func (s *Server) handleGetMCPSettings(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, s.mcpStatus(r))
}

func (s *Server) handlePutMCPSettings(w http.ResponseWriter, r *http.Request) {
	var in map[string]json.RawMessage
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	var enabled, writes *bool
	for k, v := range in {
		var b bool
		if json.Unmarshal(v, &b) != nil {
			writeError(w, http.StatusBadRequest, "invalid_input", k+": must be true or false")
			return
		}
		switch k {
		case "enabled":
			enabled = &b
		case "writes_enabled":
			writes = &b
		default:
			writeError(w, http.StatusBadRequest, "invalid_input", k+": unknown setting (expected enabled or writes_enabled)")
			return
		}
	}
	if enabled == nil && writes == nil {
		writeError(w, http.StatusBadRequest, "invalid_input", "enabled: must be true or false")
		return
	}
	actor := userFrom(r.Context()).ID
	if enabled != nil {
		if err := s.mcpSettings.Set(r.Context(), actor, *enabled, s.audit); err != nil {
			s.internal(w, err)
			return
		}
	}
	if writes != nil {
		if err := s.mcpSettings.SetWrites(r.Context(), actor, *writes, s.audit); err != nil {
			s.internal(w, err)
			return
		}
	}
	writeJSON(w, http.StatusOK, s.mcpStatus(r))
}

// ---- the user's choices about AI apps ----

func (s *Server) agentAccessStatus(r *http.Request, g agenttools.Grants) map[string]any {
	return map[string]any{"allow_writes": g.Writes, "allow_people": g.People, "instructions": g.Instructions, "owner_allows_writes": s.mcpSettings.WritesEnabled(r.Context()),
		"mcp_enabled": s.mcpSettings.Enabled(r.Context())}
}

func (s *Server) handleGetAgentAccess(w http.ResponseWriter, r *http.Request) {
	grants, err := s.agentAccess.Grants(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, s.agentAccessStatus(r, grants))
}

func (s *Server) handlePutAgentAccess(w http.ResponseWriter, r *http.Request) {
	var in map[string]json.RawMessage
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	var p agenttools.GrantsPatch
	for k, v := range in {
		switch k {
		case "allow_writes", "allow_people":
			var on *bool
			if json.Unmarshal(v, &on) != nil || on == nil {
				writeError(w, http.StatusBadRequest, "invalid_input", k+": must be true or false")
				return
			}
			if k == "allow_writes" {
				p.Writes = on
			} else {
				p.People = on
			}
		case "instructions":
			var text *string
			if json.Unmarshal(v, &text) != nil || text == nil {
				writeError(w, http.StatusBadRequest, "invalid_input", "instructions: must be a text")
				return
			}
			clean := agenttools.CleanInstructions(*text)
			if utf8.RuneCountInString(clean) > agenttools.MaxInstructions {
				writeError(w, http.StatusBadRequest, "invalid_input", fmt.Sprintf("instructions: at most %d characters", agenttools.MaxInstructions))
				return
			}
			p.Instructions = &clean
		default:
			writeError(w, http.StatusBadRequest, "invalid_input", k+": unknown field (expected allow_writes, allow_people or instructions)")
			return
		}
	}
	if len(in) == 0 {
		writeError(w, http.StatusBadRequest, "invalid_input", "allow_writes, allow_people or instructions: is required")
		return
	}
	grants, err := s.agentAccess.Set(r.Context(), userFrom(r.Context()).ID, p, s.audit)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, s.agentAccessStatus(r, grants))
}
