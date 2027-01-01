package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/auth"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Agent access to all projects of a workspace (OpenSpec change
// agent-project-access). The owner of an agent account switches it on per
// workspace; the server then keeps the agent in every project of that
// workspace the owner owns or administers, except projects kept away from AI
// assistants and projects that leave the agent out. The membership is server
// state (sync design: membership is never an op); reconcileAgentAccess brings
// it in line after every change that can widen it, and every recomputation of
// a project drops what no longer holds.

func (s *Server) registerAgentWorkspaceAccessRoutes(mux *routes) {
	mux.handle("GET /api/v1/agents/{id}/workspaces/{workspaceId}/access", signedIn.FullTokens(), s.handleGetAgentWorkspaceAccess)
	mux.handle("PUT /api/v1/agents/{id}/workspaces/{workspaceId}/access", signedIn.FullTokens().DemoDenied(), s.handlePutAgentWorkspaceAccess)
	mux.handle("PUT /api/v1/projects/{id}/agents/{agentId}/left-out", signedIn.FullTokens().DemoDenied(), s.handlePutAgentLeftOut)
}

// ownedAgentWorkspace checks that the path names one of the caller's agent
// accounts and one of the caller's workspaces, answering 404 otherwise.
func (s *Server) ownedAgentWorkspace(w http.ResponseWriter, r *http.Request) (agentID, workspaceID string, ok bool) {
	u := userFrom(r.Context())
	agentID, workspaceID = r.PathValue("id"), r.PathValue("workspaceId")
	owner, err := s.auth.AgentOwnerID(r.Context(), agentID)
	if errors.Is(err, auth.ErrNotFound) || (err == nil && owner != u.ID) {
		writeError(w, http.StatusNotFound, "not_found", "agent account not found")
		return "", "", false
	}
	if err != nil {
		s.internal(w, err)
		return "", "", false
	}
	if _, err := s.sync.WorkspaceByID(r.Context(), u.ID, workspaceID); errors.Is(err, opsync.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "workspace not found")
		return "", "", false
	} else if err != nil {
		s.internal(w, err)
		return "", "", false
	}
	return agentID, workspaceID, true
}

func (s *Server) writeAgentWorkspaceAccess(w http.ResponseWriter, r *http.Request, agentID, workspaceID string) {
	managed, err := s.sync.ManagedProjects(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return
	}
	acc, err := s.sync.AgentAccessOf(r.Context(), agentID, workspaceID, managed)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, acc)
}

func (s *Server) handleGetAgentWorkspaceAccess(w http.ResponseWriter, r *http.Request) {
	agentID, workspaceID, ok := s.ownedAgentWorkspace(w, r)
	if !ok {
		return
	}
	s.writeAgentWorkspaceAccess(w, r, agentID, workspaceID)
}

func (s *Server) handlePutAgentWorkspaceAccess(w http.ResponseWriter, r *http.Request) {
	agentID, workspaceID, ok := s.ownedAgentWorkspace(w, r)
	if !ok {
		return
	}
	var in map[string]json.RawMessage
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	var all bool
	raw, has := in["allProjects"]
	if !has || strings.TrimSpace(string(raw)) == "null" || json.Unmarshal(raw, &all) != nil {
		writeError(w, http.StatusBadRequest, "invalid_input", "allProjects: must be true or false")
		return
	}
	for k := range in {
		if k != "allProjects" && k != "leftOut" {
			writeError(w, http.StatusBadRequest, "invalid_input", k+": unknown field")
			return
		}
	}
	u := userFrom(r.Context())
	ctx := r.Context()
	managed, err := s.sync.ManagedProjects(ctx, u.ID)
	if err != nil {
		s.internal(w, err)
		return
	}
	before, err := s.sync.AgentAccessOf(ctx, agentID, workspaceID, managed)
	if err != nil {
		s.internal(w, err)
		return
	}
	leftOut := before.LeftOut
	if raw, has := in["leftOut"]; has {
		leftOut = nil
		if strings.TrimSpace(string(raw)) == "null" || json.Unmarshal(raw, &leftOut) != nil || len(leftOut) > 1000 {
			writeError(w, http.StatusBadRequest, "invalid_input", "leftOut: must be a list of project ids")
			return
		}
	}
	if err := s.sync.SetAgentAccess(ctx, u.ID, agentID, workspaceID, all, leftOut, managed); errors.Is(err, opsync.ErrInvalidInput) {
		writeError(w, http.StatusBadRequest, "invalid_input", strings.TrimPrefix(err.Error(), opsync.ErrInvalidInput.Error()+": "))
		return
	} else if err != nil {
		s.internal(w, err)
		return
	}
	if before.AllProjects != all {
		s.audit.Record(ctx, audit.AgentWorkspaceAccess(u.ID, agentID, workspaceID, onOff(before.AllProjects), onOff(all)))
	}
	for _, id := range symmetricDiff(before.LeftOut, leftOut) {
		to := "allowed"
		if slices.Contains(leftOut, id) {
			to = "left_out"
		}
		s.audit.Record(ctx, audit.AgentLeftOut(u.ID, agentID, id, to))
	}
	s.reconcileAgentAccess(ctx, u.ID)
	s.writeAgentWorkspaceAccess(w, r, agentID, workspaceID)
}

// handlePutAgentLeftOut leaves an agent with workspace access out of one
// project, or lets it back in: {"leftOut": bool}. A project's owner and admins
// may, and so may the agent's owner. The agent must reach the project through
// workspace access or be left out of it already; otherwise 404, so the route
// tells nobody about agents they cannot see.
func (s *Server) handlePutAgentLeftOut(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := userFrom(ctx)
	projectID, agentID := r.PathValue("id"), r.PathValue("agentId")
	m, err := s.sync.ProjectMembers(ctx, u.ID, projectID)
	if err != nil {
		s.memberError(w, err)
		return
	}
	// Who may act comes first, so nobody else learns whether an agent is
	// left out: a project owner or admin, or the agent's owner.
	manager := m.Role == opsync.RoleOwner || m.Role == opsync.RoleAdmin
	owner, err := s.auth.AgentOwnerID(ctx, agentID)
	switch {
	case errors.Is(err, auth.ErrNotFound) && !manager:
		writeError(w, http.StatusForbidden, "forbidden", "only the project's owner and admins can leave an agent out")
		return
	case errors.Is(err, auth.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "no agent reaches this project through workspace access")
		return
	case err != nil:
		s.internal(w, err)
		return
	case owner != u.ID && !manager:
		writeError(w, http.StatusForbidden, "forbidden", "only the project's owner and admins can leave an agent out")
		return
	}
	reached := false
	for _, mem := range m.Members {
		if mem.UserID == agentID && slices.ContainsFunc(mem.Via, func(g opsync.GroupRef) bool { return g.ID == opsync.ViaWorkspaceAccess }) {
			reached = true
		}
	}
	left, err := s.sync.AgentLeftOut(ctx, agentID, projectID)
	if err != nil {
		s.internal(w, err)
		return
	}
	if !reached && !left {
		writeError(w, http.StatusNotFound, "not_found", "no agent reaches this project through workspace access")
		return
	}
	var in map[string]json.RawMessage
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	var out bool
	raw, has := in["leftOut"]
	if !has || len(in) != 1 || strings.TrimSpace(string(raw)) == "null" || json.Unmarshal(raw, &out) != nil {
		writeError(w, http.StatusBadRequest, "invalid_input", "leftOut: must be true or false")
		return
	}
	if out != left {
		if err := s.sync.SetAgentLeftOut(ctx, u.ID, agentID, projectID, out); err != nil {
			s.internal(w, err)
			return
		}
		to := "allowed"
		if out {
			to = "left_out"
		}
		s.audit.Record(ctx, audit.AgentLeftOut(u.ID, agentID, projectID, to))
		s.reconcileAgentAccess(ctx, owner)
	}
	writeJSON(w, http.StatusOK, map[string]any{"leftOut": out})
}

func onOff(on bool) string {
	if on {
		return "on"
	}
	return "off"
}

// symmetricDiff lists the ids in exactly one of a and b.
func symmetricDiff(a, b []string) []string {
	var out []string
	for _, x := range a {
		if !slices.Contains(b, x) {
			out = append(out, x)
		}
	}
	for _, x := range b {
		if !slices.Contains(a, x) && !slices.Contains(out, x) {
			out = append(out, x)
		}
	}
	return out
}

// projectOps sorts a batch's project writes: created lists projects a batch
// may create (a name or created_at, which a new project always carries), moved
// those it moves (parent or workspace), archives or deletes. Only these can
// change what an agent with workspace access reaches; a colour costs nothing.
func projectOps(ops []opsync.Op) (created, moved []string) {
	for _, op := range ops {
		if op.Entity != "project" {
			continue
		}
		switch op.Field {
		case "parent_id", "workspace_id", "archived", "deleted_at":
			if !slices.Contains(moved, op.EntityID) {
				moved = append(moved, op.EntityID)
			}
		case "name", "created_at":
			if !slices.Contains(created, op.EntityID) {
				created = append(created, op.EntityID)
			}
		}
	}
	return created, moved
}

// afterProjectOps keeps workspace access right after someone's batch: the
// writer's agents gain a new project; for a moved one, the owners it concerns
// are reconciled and every granted project is recomputed, so a project moved
// under one kept away from AI assistants drops its agents whoever moved it.
func (s *Server) afterProjectOps(ctx context.Context, writerID string, ops []opsync.Op) {
	created, moved := projectOps(ops)
	if len(created)+len(moved) == 0 {
		return
	}
	s.reconcileAgentAccess(ctx, writerID)
	if len(moved) == 0 {
		return
	}
	for _, id := range moved {
		s.reconcileProjectAgentAccess(ctx, id)
	}
	s.recomputeAgentGrants(ctx)
}

// recomputeAgentGrants recomputes every project an agent reaches through
// workspace access and wakes whoever changed.
func (s *Server) recomputeAgentGrants(ctx context.Context) {
	audience, err := s.sync.RecomputeAgentGrants(context.WithoutCancel(ctx))
	if err != nil {
		s.log.Warn("agent workspace access", "err", err)
	}
	if len(audience) > 0 {
		s.sync.NotifyMembership(audience)
	}
}

// reconcileProjectAgentAccess reconciles every owner a change to one project
// can concern: owners of agents in it through workspace access, and its owner
// and admins who have agents with workspace access.
func (s *Server) reconcileProjectAgentAccess(ctx context.Context, projectID string) {
	owners, err := s.sync.AgentAccessOwners(ctx, projectID)
	if err != nil {
		s.log.Warn("agent workspace access", "err", err)
		return
	}
	for _, o := range owners {
		s.reconcileAgentAccess(ctx, o)
	}
}

// reconcileAllAgentAccess reconciles every owner whose agents have workspace
// access on, for a change that can reach projects below the one changed.
func (s *Server) reconcileAllAgentAccess(ctx context.Context) {
	owners, err := s.sync.AgentAccessAllOwners(ctx)
	if err != nil {
		s.log.Warn("agent workspace access", "err", err)
		return
	}
	for _, o := range owners {
		s.reconcileAgentAccess(ctx, o)
	}
}

// reconcileAgentAccess gives each of ownerID's agents a workspace-access grant
// on every project it should reach and takes away the others. Failures are
// logged: the next change reconciles again, and what no longer holds is
// already dropped by every recomputation of a project.
func (s *Server) reconcileAgentAccess(ctx context.Context, ownerID string) {
	ctx = opsync.WithoutReach(context.WithoutCancel(ctx))
	has, err := s.sync.HasAgentAccess(ctx, ownerID)
	if err != nil || !has {
		if err != nil {
			s.log.Warn("agent workspace access", "err", err)
		}
		return
	}
	st, err := s.sync.AgentAccessStateOf(ctx, ownerID)
	if err != nil {
		s.log.Warn("agent workspace access", "err", err)
		return
	}
	managed, err := s.sync.ManagedProjects(ctx, ownerID)
	if err != nil {
		s.log.Warn("agent workspace access", "err", err)
		return
	}
	kept := map[string]bool{}
	if s.agentExclusions != nil {
		states, err := s.agentExclusions.For(ctx, s.sync, ownerID)
		if err != nil {
			s.log.Warn("agent workspace access", "err", err)
			return
		}
		for id, k := range states {
			kept[id] = k.KeptAway
		}
	}
	// An encrypted account cannot share a project (e2ee D8), so only its
	// shared projects are reached.
	encrypted, err := s.encryptionEnabled(ctx, ownerID)
	if err != nil {
		s.log.Warn("agent workspace access", "err", err)
		return
	}
	agents := map[string]bool{}
	for a := range st.On {
		agents[a] = true
	}
	for a := range st.Granted {
		agents[a] = true
	}
	var audience []string
	for agentID := range agents {
		want := map[string]bool{}
		for _, p := range managed {
			switch {
			case !st.On[agentID][p.WorkspaceID], st.LeftOut[agentID][p.ID], kept[p.ID]:
			case !p.Shared && (encrypted || p.Archived):
			default:
				want[p.ID] = true
			}
		}
		for _, p := range managed {
			if !want[p.ID] || st.Granted[agentID][p.ID] {
				continue
			}
			if !s.agentJoinsProjectWorkspace(ctx, ownerID, agentID, p.ID) {
				continue
			}
			ch, err := s.sync.SetAgentProjectGrant(ctx, ownerID, p.ID, agentID, true)
			switch {
			case errors.Is(err, opsync.ErrAgentAccessRefused), errors.Is(err, opsync.ErrNotInWorkspace),
				errors.Is(err, opsync.ErrProjectIDConflict), errors.Is(err, opsync.ErrNotFound):
				continue
			case err != nil:
				s.log.Warn("agent workspace access", "project", p.ID, "err", err)
				continue
			}
			audience = append(audience, ch.Audience...)
		}
		for projectID := range st.Granted[agentID] {
			if want[projectID] {
				continue
			}
			ch, err := s.sync.SetAgentProjectGrant(ctx, ownerID, projectID, agentID, false)
			if err != nil {
				s.log.Warn("agent workspace access", "project", projectID, "err", err)
				continue
			}
			audience = append(audience, ch.Audience...)
		}
	}
	if len(audience) > 0 {
		s.sync.NotifyMembership(audience)
	}
}

// agentJoinsProjectWorkspace adds the agent to the created workspace a project
// belongs to when it is not in it yet, as adding it by hand does (#2993). It
// reports false when the agent cannot be there.
func (s *Server) agentJoinsProjectWorkspace(ctx context.Context, ownerID, agentID, projectID string) bool {
	ws, err := s.sync.ClosedWorkspaceOf(ctx, projectID)
	if err != nil {
		s.log.Warn("agent workspace access", "project", projectID, "err", err)
		return false
	}
	if ws == "" {
		return true
	}
	ch, err := s.sync.AddWorkspaceMember(ctx, ownerID, ws, agentID, opsync.WorkspaceMember)
	switch {
	case errors.Is(err, opsync.ErrAlreadyMember):
		return true
	case err != nil:
		return false
	}
	s.audit.Record(ctx, audit.WorkspaceMemberAdded(ownerID, agentID, ws, opsync.WorkspaceMember))
	s.dropInvitations(ctx, auth.InvitationWorkspace, ws, agentID)
	s.sync.NotifyMembership(ch.Audience)
	return true
}
