package sync

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"sort"

	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Agent access to all projects of a workspace (OpenSpec change
// agent-project-access). The owner of an agent account switches on "Access all
// projects in this workspace"; the server then keeps a grant in
// agent_project_grants for every project of that workspace the owner owns or
// administers, and project_members is recomputed from those grants like from
// group grants, marked via = ViaWorkspaceAccess. Grants are server access
// state, never ops. A grant counts only while the switch is on for the
// project's workspace, the project does not leave the agent out and its owner
// is still the project's owner or an admin, so every recomputation of the
// project drops what no longer holds (a lost role, a removed switch) at once.
// Adding grants for new projects is the reconciliation's job (httpapi).

// ViaWorkspaceAccess marks a membership that comes from an agent account's
// workspace access, in project_members.via and the member lists.
const ViaWorkspaceAccess = "workspace-access"

// ErrAgentAccessRefused: the project cannot take the agent through workspace
// access (the owner may not share it, or it is in another workspace).
var ErrAgentAccessRefused = errors.New("the project cannot take the agent")

// fullWorkspace is the workspace a project belongs to, with the default
// workspace named by its id: the default workspace of the project's owner.
func fullWorkspace(ctx context.Context, q querier, projectID, ownerID string) (string, error) {
	ws, err := projectWorkspace(ctx, q, projectID)
	if err != nil || ws != "" {
		return ws, err
	}
	return store.DefaultWorkspaceID(ownerID), nil
}

// putWorkspaceAccessAgents adds to want the agents that reach the project
// through workspace access and still may: called by wantedMembers once every
// grant of people and groups is in want, so the agent owner's role is known.
func putWorkspaceAccessAgents(ctx context.Context, tx *sql.Tx, projectID, ownerID string, want map[string]*effective, put func(user, role, via string)) error {
	type row struct{ agent, owner string }
	rows, err := store.AppendRows(ctx, tx, []row{}, func(sc store.Scanner) (row, error) {
		var r row
		err := sc.Scan(&r.agent, &r.owner)
		return r, err
	}, `SELECT g.agent_id, a.owner_id FROM agent_project_grants g JOIN agent_accounts a ON a.user_id = g.agent_id
		WHERE g.project_id = ? AND NOT EXISTS (SELECT 1 FROM agent_project_leave_outs l WHERE l.agent_id = g.agent_id AND l.project_id = g.project_id)
		ORDER BY g.agent_id`, projectID)
	if err != nil || len(rows) == 0 {
		return err
	}
	// Kept away from AI assistants, by the project or any ancestor, whoever
	// can see them: decided here, so no caller's view of the tree matters.
	if kept, err := keptAwayFromAgents(ctx, tx, projectID); err != nil || kept {
		return err
	}
	ws, err := fullWorkspace(ctx, tx, projectID, ownerID)
	if err != nil {
		return err
	}
	for _, r := range rows {
		if e := want[r.owner]; e == nil || (e.role != RoleOwner && e.role != RoleAdmin) {
			continue
		}
		// An agent taken out of a created workspace's directory leaves its
		// projects too.
		if err := requireInDirectory(ctx, tx, projectID, r.agent); errors.Is(err, ErrNotInWorkspace) {
			continue
		} else if err != nil {
			return err
		}
		var one int
		err := tx.QueryRowContext(ctx, `SELECT 1 FROM agent_workspace_access WHERE agent_id = ? AND workspace_id = ?`, r.agent, ws).Scan(&one)
		if errors.Is(err, sql.ErrNoRows) {
			continue
		}
		if err != nil {
			return err
		}
		put(r.agent, RoleEditor, ViaWorkspaceAccess)
	}
	return nil
}

// keptAwayFromAgents reports whether the project or one of its ancestors is
// kept away from AI assistants (project_agent_exclusions). It follows the
// shared project's parent_id, or for an unshared one every personal record of
// it: a record someone else wrote with the same id can only hide more, never
// less, which is the safe side.
func keptAwayFromAgents(ctx context.Context, q querier, projectID string) (bool, error) {
	seen := map[string]bool{}
	queue := []string{projectID}
	for len(queue) > 0 && len(seen) < 256 {
		id := queue[0]
		queue = queue[1:]
		if id == "" || seen[id] {
			continue
		}
		seen[id] = true
		var one int
		err := q.QueryRowContext(ctx, `SELECT 1 FROM project_agent_exclusions WHERE project_id = ?`, id).Scan(&one)
		if err == nil {
			return true, nil
		}
		if !errors.Is(err, sql.ErrNoRows) {
			return false, err
		}
		parents, err := store.AppendRows(ctx, q, nil, func(row store.Scanner) (string, error) {
			var raw string
			err := row.Scan(&raw)
			return StringOf([]byte(raw)), err
		}, `SELECT f.value FROM scope_fields f WHERE f.entity = 'project' AND f.entity_id = ? AND f.field = 'parent_id'
			AND (f.scope_id = 'project:' || f.entity_id
				OR (f.scope_id LIKE 'user:%' AND NOT EXISTS (SELECT 1 FROM project_scopes ps WHERE ps.project_id = f.entity_id)))`, id)
		if err != nil {
			return false, err
		}
		queue = append(queue, parents...)
	}
	return false, nil
}

// RecomputeAgentGrants recomputes every project that holds a workspace-access
// grant, so what no longer holds (a project moved under one kept away, or to
// another workspace, by someone else) drops at once. It returns who to wake.
func (s *Service) RecomputeAgentGrants(ctx context.Context) ([]string, error) {
	projects, err := store.AppendRows(ctx, s.db, nil, store.ScanString, `SELECT DISTINCT project_id FROM agent_project_grants ORDER BY 1`)
	if err != nil {
		return nil, err
	}
	var audience []string
	for _, p := range projects {
		ch, err := s.recomputeAgentProject(ctx, p, nil)
		if err != nil {
			return audience, err
		}
		audience = append(audience, ch.Audience...)
	}
	return audience, nil
}

// AgentWorkspaceAccess is an agent's access in one workspace: the switch and
// the projects of that workspace it is left out of.
type AgentWorkspaceAccess struct {
	WorkspaceID string   `json:"workspaceId"`
	AllProjects bool     `json:"allProjects"`
	LeftOut     []string `json:"leftOut"`
}

// ManagedProject is a live project a person owns or administers: the projects
// workspace access can reach.
type ManagedProject struct {
	ID          string
	WorkspaceID string
	Role        string
	Shared      bool
	Archived    bool
}

// ManagedProjects lists the live projects userID owns or administers, shared
// or not, with the workspace each belongs to.
func (s *Service) ManagedProjects(ctx context.Context, userID string) ([]ManagedProject, error) {
	type sharedRow struct{ id, role, owner string }
	shared, err := store.AppendRows(ctx, s.db, []sharedRow{}, func(sc store.Scanner) (sharedRow, error) {
		var r sharedRow
		err := sc.Scan(&r.id, &r.role, &r.owner)
		return r, err
	}, `SELECT m.project_id, m.role, ps.owner_id FROM project_members m JOIN project_scopes ps ON ps.project_id = m.project_id
		WHERE m.user_id = ? AND m.role IN ('owner','admin') ORDER BY m.project_id`, userID)
	if err != nil {
		return nil, err
	}
	own, err := store.AppendRows(ctx, s.db, nil, store.ScanString, `SELECT DISTINCT f.entity_id FROM scope_fields f
		WHERE f.scope_id = ? AND f.entity = 'project' AND NOT EXISTS (SELECT 1 FROM project_scopes ps WHERE ps.project_id = f.entity_id)
		ORDER BY f.entity_id`, PersonalScope(userID))
	if err != nil {
		return nil, err
	}
	out := make([]ManagedProject, 0, len(shared)+len(own))
	add := func(id, role, owner string, isShared bool) error {
		_, live, err := projectStatus(ctx, s.db, id)
		if err != nil || !live {
			return err
		}
		ws, err := fullWorkspace(ctx, s.db, id, owner)
		if err != nil {
			return err
		}
		scope := PersonalScope(owner)
		if isShared {
			scope = ProjectScope(id)
		}
		var archived string
		_ = s.db.QueryRowContext(ctx, `SELECT value FROM scope_fields WHERE scope_id = ? AND entity = 'project' AND entity_id = ? AND field = 'archived'`, scope, id).Scan(&archived)
		out = append(out, ManagedProject{ID: id, WorkspaceID: ws, Role: role, Shared: isShared, Archived: archived == "true"})
		return nil
	}
	for _, r := range shared {
		if err := add(r.id, r.role, r.owner, true); err != nil {
			return nil, err
		}
	}
	for _, id := range own {
		if err := add(id, RoleOwner, userID, false); err != nil {
			return nil, err
		}
	}
	return out, nil
}

// AgentAccessOf reads an agent's access in one workspace. The left-out list
// holds the projects of that workspace among managed (the owner's projects).
func (s *Service) AgentAccessOf(ctx context.Context, agentID, workspaceID string, managed []ManagedProject) (AgentWorkspaceAccess, error) {
	out := AgentWorkspaceAccess{WorkspaceID: workspaceID, LeftOut: []string{}}
	var one int
	err := s.db.QueryRowContext(ctx, `SELECT 1 FROM agent_workspace_access WHERE agent_id = ? AND workspace_id = ?`, agentID, workspaceID).Scan(&one)
	switch {
	case err == nil:
		out.AllProjects = true
	case !errors.Is(err, sql.ErrNoRows):
		return out, err
	}
	left, err := store.StringSet(ctx, s.db, `SELECT project_id FROM agent_project_leave_outs WHERE agent_id = ?`, agentID)
	if err != nil {
		return out, err
	}
	for _, p := range managed {
		if p.WorkspaceID == workspaceID && left[p.ID] {
			out.LeftOut = append(out.LeftOut, p.ID)
		}
	}
	sort.Strings(out.LeftOut)
	return out, nil
}

// SetAgentAccess stores an agent's switch in a workspace and replaces its
// left-out projects among managed's projects of that workspace. It changes no
// membership: the caller reconciles afterwards.
func (s *Service) SetAgentAccess(ctx context.Context, actorID, agentID, workspaceID string, on bool, leftOut []string, managed []ManagedProject) error {
	inWS := map[string]bool{}
	for _, p := range managed {
		if p.WorkspaceID == workspaceID {
			inWS[p.ID] = true
		}
	}
	for _, id := range leftOut {
		if !inWS[id] {
			return fmt.Errorf("%w: leftOut: %s is not one of your projects in this workspace", ErrInvalidInput, id)
		}
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	now := s.now().UnixMilli()
	if on {
		_, err = tx.ExecContext(ctx, `INSERT INTO agent_workspace_access(agent_id, workspace_id, updated_at) VALUES(?,?,?)
			ON CONFLICT(agent_id, workspace_id) DO UPDATE SET updated_at = excluded.updated_at`, agentID, workspaceID, now)
	} else {
		_, err = tx.ExecContext(ctx, `DELETE FROM agent_workspace_access WHERE agent_id = ? AND workspace_id = ?`, agentID, workspaceID)
	}
	if err != nil {
		return err
	}
	want := map[string]bool{}
	for _, id := range leftOut {
		want[id] = true
	}
	for id := range inWS {
		if want[id] {
			_, err = tx.ExecContext(ctx, `INSERT OR IGNORE INTO agent_project_leave_outs(agent_id, project_id, set_by, created_at) VALUES(?,?,?,?)`, agentID, id, actorID, now)
		} else {
			_, err = tx.ExecContext(ctx, `DELETE FROM agent_project_leave_outs WHERE agent_id = ? AND project_id = ?`, agentID, id)
		}
		if err != nil {
			return err
		}
	}
	return tx.Commit()
}

// AgentLeftOut reports whether a project leaves the agent out.
func (s *Service) AgentLeftOut(ctx context.Context, agentID, projectID string) (bool, error) {
	var one int
	err := s.db.QueryRowContext(ctx, `SELECT 1 FROM agent_project_leave_outs WHERE agent_id = ? AND project_id = ?`, agentID, projectID).Scan(&one)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	return err == nil, err
}

// SetAgentLeftOut leaves an agent out of a project or lets it back in. It
// changes no membership: the caller reconciles the agent's owner afterwards.
func (s *Service) SetAgentLeftOut(ctx context.Context, actorID, agentID, projectID string, out bool) error {
	var err error
	if out {
		_, err = s.db.ExecContext(ctx, `INSERT OR IGNORE INTO agent_project_leave_outs(agent_id, project_id, set_by, created_at) VALUES(?,?,?,?)`,
			agentID, projectID, actorID, s.now().UnixMilli())
	} else {
		_, err = s.db.ExecContext(ctx, `DELETE FROM agent_project_leave_outs WHERE agent_id = ? AND project_id = ?`, agentID, projectID)
	}
	return err
}

// AgentAccessState is what reconciling one owner's agents needs.
type AgentAccessState struct {
	// On: agent → workspaces where its switch is on.
	On map[string]map[string]bool
	// LeftOut: agent → projects that leave it out.
	LeftOut map[string]map[string]bool
	// Granted: agent → projects it holds a workspace-access grant on.
	Granted map[string]map[string]bool
}

// AgentAccessStateOf reads the access state of every agent ownerID owns.
func (s *Service) AgentAccessStateOf(ctx context.Context, ownerID string) (AgentAccessState, error) {
	st := AgentAccessState{On: map[string]map[string]bool{}, LeftOut: map[string]map[string]bool{}, Granted: map[string]map[string]bool{}}
	for _, q := range []struct {
		into  map[string]map[string]bool
		query string
	}{
		{st.On, `SELECT w.agent_id, w.workspace_id FROM agent_workspace_access w JOIN agent_accounts a ON a.user_id = w.agent_id WHERE a.owner_id = ?`},
		{st.LeftOut, `SELECT l.agent_id, l.project_id FROM agent_project_leave_outs l JOIN agent_accounts a ON a.user_id = l.agent_id WHERE a.owner_id = ?`},
		{st.Granted, `SELECT g.agent_id, g.project_id FROM agent_project_grants g JOIN agent_accounts a ON a.user_id = g.agent_id WHERE a.owner_id = ?`},
	} {
		rows, err := s.db.QueryContext(ctx, q.query, ownerID)
		if err != nil {
			return st, err
		}
		for rows.Next() {
			var a, b string
			if err := rows.Scan(&a, &b); err != nil {
				rows.Close()
				return st, err
			}
			if q.into[a] == nil {
				q.into[a] = map[string]bool{}
			}
			q.into[a][b] = true
		}
		rows.Close()
		if err := rows.Err(); err != nil {
			return st, err
		}
	}
	return st, nil
}

// HasAgentAccess reports whether ownerID has an agent with workspace access
// switched on or a grant from it, so reconciling them can be skipped otherwise.
func (s *Service) HasAgentAccess(ctx context.Context, ownerID string) (bool, error) {
	var n int
	err := s.db.QueryRowContext(ctx, `SELECT (SELECT COUNT(*) FROM agent_workspace_access w JOIN agent_accounts a ON a.user_id = w.agent_id WHERE a.owner_id = ?)
		+ (SELECT COUNT(*) FROM agent_project_grants g JOIN agent_accounts a ON a.user_id = g.agent_id WHERE a.owner_id = ?)`, ownerID, ownerID).Scan(&n)
	return n > 0, err
}

// AgentAccessOwners lists the owners of agents that hold a workspace-access
// grant on the project, and the project's owners and admins who have an agent
// with workspace access on: whoever a change to the project may concern.
func (s *Service) AgentAccessOwners(ctx context.Context, projectID string) ([]string, error) {
	return store.AppendRows(ctx, s.db, nil, store.ScanString, `SELECT a.owner_id FROM agent_project_grants g JOIN agent_accounts a ON a.user_id = g.agent_id WHERE g.project_id = ?
		UNION SELECT m.user_id FROM project_members m WHERE m.project_id = ? AND m.role IN ('owner','admin')
			AND EXISTS (SELECT 1 FROM agent_workspace_access w JOIN agent_accounts a ON a.user_id = w.agent_id WHERE a.owner_id = m.user_id)
		ORDER BY 1`, projectID, projectID)
}

// AgentAccessAllOwners lists every owner with an agent whose workspace access
// is on: a project kept away or allowed again can concern any of them through
// its sub-projects, which they may administer without seeing it.
func (s *Service) AgentAccessAllOwners(ctx context.Context) ([]string, error) {
	return store.AppendRows(ctx, s.db, nil, store.ScanString, `SELECT DISTINCT a.owner_id FROM agent_workspace_access w JOIN agent_accounts a ON a.user_id = w.agent_id ORDER BY 1`)
}

// SetAgentProjectGrant gives the agent a workspace-access grant on a project
// its owner manages, sharing the project first when it is the owner's and not
// shared yet, or takes the grant away. The agent must already be in the
// directory of a created workspace (the caller adds it).
func (s *Service) SetAgentProjectGrant(ctx context.Context, ownerID, projectID, agentID string, on bool) (MemberChange, error) {
	if !on {
		return s.dropAgentProjectGrant(ctx, ownerID, projectID, agentID)
	}
	return s.membershipTx(ctx, ownerID, projectID, func(tx *sql.Tx, role string, shared bool) (MemberChange, error) {
		if role != RoleOwner && role != RoleAdmin {
			return MemberChange{}, ErrAgentAccessRefused
		}
		if !shared {
			if role != RoleOwner {
				return MemberChange{}, ErrAgentAccessRefused
			}
			if err := s.share(ctx, tx, ownerID, projectID); err != nil {
				return MemberChange{}, err
			}
		}
		if err := requireInDirectory(ctx, tx, projectID, agentID); err != nil {
			return MemberChange{}, err
		}
		from, err := memberRole(ctx, tx, projectID, agentID)
		if err != nil {
			return MemberChange{}, err
		}
		if _, err := tx.ExecContext(ctx, `INSERT OR IGNORE INTO agent_project_grants(project_id, agent_id, created_at) VALUES(?,?,?)`,
			projectID, agentID, s.now().UnixMilli()); err != nil {
			return MemberChange{}, err
		}
		return s.recomputeFor(ctx, tx, ownerID, projectID, agentID, from)
	})
}

// dropAgentProjectGrant removes a workspace-access grant and recomputes the
// project, also when the owner has lost their own access to it meanwhile.
func (s *Service) dropAgentProjectGrant(ctx context.Context, ownerID, projectID, agentID string) (MemberChange, error) {
	return s.recomputeAgentProject(ctx, projectID, func(tx *sql.Tx) (string, string, error) {
		if _, err := tx.ExecContext(ctx, `DELETE FROM agent_project_grants WHERE project_id = ? AND agent_id = ?`, projectID, agentID); err != nil {
			return "", "", err
		}
		return ownerID, agentID, nil
	})
}

// recomputeAgentProject recomputes a project after change (when given) ran in
// the same transaction, and wakes whoever was or is in it. change names the
// actor and the member whose role the answer reports; without it the
// project's owner acts.
func (s *Service) recomputeAgentProject(ctx context.Context, projectID string, change func(*sql.Tx) (actor, target string, err error)) (MemberChange, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return MemberChange{}, err
	}
	defer tx.Rollback()
	before, err := scopeUsers(ctx, tx, ProjectScope(projectID))
	if err != nil {
		return MemberChange{}, err
	}
	var ownerID, agentID string
	if change != nil {
		if ownerID, agentID, err = change(tx); err != nil {
			return MemberChange{}, err
		}
	} else if err := tx.QueryRowContext(ctx, `SELECT owner_id FROM project_scopes WHERE project_id = ?`, projectID).Scan(&ownerID); errors.Is(err, sql.ErrNoRows) {
		return MemberChange{}, nil
	} else if err != nil {
		return MemberChange{}, err
	}
	from, err := memberRole(ctx, tx, projectID, agentID)
	if err != nil {
		return MemberChange{}, err
	}
	ch, err := s.recomputeFor(ctx, tx, ownerID, projectID, agentID, from)
	if err != nil {
		return MemberChange{}, err
	}
	after, err := scopeUsers(ctx, tx, ProjectScope(projectID))
	if err != nil {
		return MemberChange{}, err
	}
	if err := tx.Commit(); err != nil {
		return MemberChange{}, err
	}
	seen := map[string]bool{}
	for _, u := range append(append([]string{ownerID}, before...), after...) {
		if !seen[u] {
			seen[u] = true
			ch.Audience = append(ch.Audience, u)
		}
	}
	if s.observer != nil && len(ch.changes) > 0 {
		s.observer(context.WithoutCancel(ctx), ch.changes)
	}
	s.EmitHandOffs(context.WithoutCancel(ctx), ch.changes)
	return ch, nil
}

// WithoutReach drops a request's workspace limit (token-workspaces): the
// server's own upkeep of an account, such as agent workspace access, covers
// the whole account whatever token caused it.
func WithoutReach(ctx context.Context) context.Context {
	return context.WithValue(ctx, reachKey{}, nil)
}
