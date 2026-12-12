package sync

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Membership management (OpenSpec change `project-sharing`, design D5).
// Membership is authorization data that lives outside the op log: it changes only
// through these methods, called from authenticated REST routes, so two offline
// devices can never race on it.

// Membership errors, mapped to the API error envelope by the HTTP layer.
var (
	// ErrNotFound: the project does not exist for the caller (non-members get the
	// same answer so the project's existence is not revealed), or the named member
	// is not part of it.
	ErrNotFound = errors.New("not found")
	// ErrForbidden: the caller's role does not allow the change.
	ErrForbidden = errors.New("forbidden")
	// ErrAuthorDeactivated: the ops' author is a deactivated account, whose data
	// stays unchanged (user-administration "Deactivation"); a background writer
	// acting for it (a routine, an import, a sync) writes nothing.
	ErrAuthorDeactivated = errors.New("the account is deactivated")
	// ErrOwnerMustTransfer: the owner tried to leave.
	ErrOwnerMustTransfer = errors.New("the owner must transfer ownership before leaving")
	// ErrInvalidMember: bad role, the caller themselves, or a transfer target that
	// is not a member.
	ErrInvalidMember = errors.New("invalid member")
	// ErrAlreadyMember: the account is already a member of the project.
	ErrAlreadyMember = errors.New("already a member")
	// ErrProjectIDConflict: the project's id also names a project in another
	// account's personal scope, so sharing it would hand one account's project
	// to the other (harden-links-and-sharing).
	ErrProjectIDConflict = errors.New("another account has a project with the same id")
)

// Member is one person on a shared project.
type Member struct {
	UserID string `json:"userId"`
	Name   string `json:"name"`
	Email  string `json:"email"`
	Role   string `json:"role"`
	// AvatarVersion is the member's profile picture version, 0 without one
	// (settings-refresh D10); it is part of the picture's address.
	AvatarVersion int    `json:"avatarVersion,omitempty"`
	Kind          string `json:"kind,omitempty"`
	// Via lists the groups the role comes from, empty for a direct grant alone
	// (OpenSpec change workspaces). The sync response carries ids only; the
	// member route adds names.
	Via []GroupRef `json:"via"`
}

// GroupRef names a group a member's role comes from.
type GroupRef struct {
	ID   string `json:"id"`
	Name string `json:"name,omitempty"`
}

// viaOf parses project_members.via.
func viaOf(raw string) []GroupRef {
	out := []GroupRef{}
	if raw == "" {
		return out
	}
	for id := range strings.SplitSeq(raw, ",") {
		out = append(out, GroupRef{ID: id})
	}
	return out
}

// Membership is the caller's view of one shared project: their role, the owner
// and the member list. It is sent in every sync response.
type Membership struct {
	ProjectID string   `json:"projectId"`
	Role      string   `json:"role"`
	OwnerID   string   `json:"ownerId"`
	Members   []Member `json:"members"`
	// Grants lists the project's group grants (member route only).
	Grants []Grant `json:"grants,omitempty"`
}

// MemberChange reports a successful membership change: the target's role before
// and after ("" for none) and every user whose devices should be told.
type MemberChange struct {
	From     string
	To       string
	Audience []string
	// Unassigned lists the tasks whose assignee was cleared by server-written ops
	// because the target left the project (task-assignment design D3).
	Unassigned []string
	// changes are the winning field changes of those ops, handed to the observer
	// after commit like any Apply batch.
	changes []Change
	// Subprojects is what including the sub-projects did, nil when the change
	// did not include them (share-sub-projects).
	Subprojects *Subprojects
}

// ValidMemberRole reports whether role can be granted through add or change-role
// (ownership moves only by transfer).
func ValidMemberRole(role string) bool {
	return role == RoleViewer || role == RoleEditor || role == RoleAdmin
}

// Memberships lists every shared project the user belongs to, ordered by project id.
func (s *Service) Memberships(ctx context.Context, userID string) ([]Membership, error) {
	out, err := store.AppendRows(ctx, s.db, []Membership{}, func(row store.Scanner) (Membership, error) {
		var m Membership
		err := row.Scan(&m.ProjectID, &m.Role, &m.OwnerID)
		return m, err
	}, `SELECT m.project_id, m.role, p.owner_id FROM project_members m
		JOIN project_scopes p ON p.project_id = m.project_id WHERE m.user_id = ? ORDER BY m.project_id`, userID)
	if err != nil {
		return nil, err
	}
	if len(out) == 0 {
		return out, nil
	}
	// Every project's members in one query rather than one per project.
	rows, err := s.db.QueryContext(ctx, `SELECT m.project_id, m.user_id, COALESCE(u.name,''), COALESCE(u.email,''), m.role, COALESCE(MAX(up.avatar_version,0),0), CASE WHEN a.user_id IS NOT NULL THEN 'agent' ELSE '' END, m.via FROM project_members m
		LEFT JOIN users u ON u.id = m.user_id LEFT JOIN user_profiles up ON up.user_id = m.user_id LEFT JOIN agent_accounts a ON a.user_id = m.user_id
		WHERE m.project_id IN (SELECT project_id FROM project_members WHERE user_id = ?) ORDER BY m.project_id, m.user_id`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	byProject := map[string][]Member{}
	for rows.Next() {
		var pid, via string
		var m Member
		if err := rows.Scan(&pid, &m.UserID, &m.Name, &m.Email, &m.Role, &m.AvatarVersion, &m.Kind, &via); err != nil {
			return nil, err
		}
		m.Via = viaOf(via)
		byProject[pid] = append(byProject[pid], m)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	for i := range out {
		out[i].Members = sortMembers(byProject[out[i].ProjectID])
	}
	return out, nil
}

// SharesProject reports whether two accounts are members of a common shared
// project: who may see the other's profile picture (settings-refresh D10).
func (s *Service) SharesProject(ctx context.Context, a, b string) (bool, error) {
	var n int
	err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM project_members x JOIN project_members y ON y.project_id = x.project_id
		WHERE x.user_id = ? AND y.user_id = ?`, a, b).Scan(&n)
	return n > 0, err
}

// MemberProjectRoles lists the projects userID is a member of, with its role:
// what an agent account's owner sees of where the agent works (agent-accounts).
func (s *Service) MemberProjectRoles(ctx context.Context, userID string) (map[string]string, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT project_id, role FROM project_members WHERE user_id = ?`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var id, role string
		if err := rows.Scan(&id, &role); err != nil {
			return nil, err
		}
		out[id] = role
	}
	return out, rows.Err()
}

// Acquainted reports whether two accounts already share a shared project
// (any role, direct or through a group) or a created workspace: adding one by
// email then needs no invitation (member-add-consent D1). A default workspace
// never has a second member, so it never counts.
func (s *Service) Acquainted(ctx context.Context, a, b string) (bool, error) {
	var ok bool
	err := s.db.QueryRowContext(ctx, `SELECT EXISTS(SELECT 1 FROM project_members x JOIN project_members y ON y.project_id = x.project_id
			WHERE x.user_id = ? AND y.user_id = ?)
		OR EXISTS(SELECT 1 FROM workspace_members x JOIN workspace_members y ON y.workspace_id = x.workspace_id
			JOIN workspaces w ON w.id = x.workspace_id WHERE x.user_id = ? AND y.user_id = ? AND w.kind = 'created' AND w.deleted_at IS NULL)`,
		a, b, a, b).Scan(&ok)
	return ok, err
}

var roleOrder = map[string]int{RoleOwner: 0, RoleAdmin: 1, RoleEditor: 2, RoleViewer: 3}

func members(ctx context.Context, q querier, projectID string) ([]Member, error) {
	out, err := store.AppendRows(ctx, q, []Member{}, func(row store.Scanner) (Member, error) {
		var m Member
		var via string
		if err := row.Scan(&m.UserID, &m.Name, &m.Email, &m.Role, &m.AvatarVersion, &via); err != nil {
			return m, err
		}
		m.Via = viaOf(via)
		return m, nil
	}, `SELECT m.user_id, COALESCE(u.name,''), COALESCE(u.email,''), m.role, COALESCE(MAX(up.avatar_version,0),0), m.via FROM project_members m
		LEFT JOIN users u ON u.id = m.user_id LEFT JOIN user_profiles up ON up.user_id = m.user_id WHERE m.project_id = ?`, projectID)
	if err != nil {
		return nil, err
	}
	return sortMembers(out), nil
}

// sortMembers orders a project's members by role (owner first), then email.
func sortMembers(out []Member) []Member {
	if out == nil {
		out = []Member{}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if roleOrder[out[i].Role] != roleOrder[out[j].Role] {
			return roleOrder[out[i].Role] < roleOrder[out[j].Role]
		}
		return out[i].Email < out[j].Email
	})
	return out
}

// projectRole is the actor's role on a project: from project_members once the
// project is shared, otherwise RoleOwner when the project lives (not deleted) in
// the actor's personal scope. shared reports whether a scope exists.
func projectRole(ctx context.Context, q querier, actorID, projectID string) (role string, shared bool, err error) {
	var owner string
	err = q.QueryRowContext(ctx, `SELECT owner_id FROM project_scopes WHERE project_id = ?`, projectID).Scan(&owner)
	switch {
	case err == nil:
		err = q.QueryRowContext(ctx, `SELECT role FROM project_members WHERE project_id = ? AND user_id = ?`, projectID, actorID).Scan(&role)
		if errors.Is(err, sql.ErrNoRows) {
			return "", true, nil
		}
		return role, true, err
	case !errors.Is(err, sql.ErrNoRows):
		return "", false, err
	}
	var deleted sql.NullString
	err = q.QueryRowContext(ctx, `SELECT (SELECT value FROM scope_fields WHERE scope_id = ? AND entity = 'project' AND entity_id = ? AND field = 'deleted_at')
		FROM scope_fields WHERE scope_id = ? AND entity = 'project' AND entity_id = ? LIMIT 1`,
		PersonalScope(actorID), projectID, PersonalScope(actorID), projectID).Scan(&deleted)
	if errors.Is(err, sql.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	if deleted.Valid && deleted.String != "null" {
		return "", false, nil
	}
	return RoleOwner, false, nil
}

// ProjectMembers returns the caller's view of a project's membership. A project
// the caller owns but has not shared lists only the owner. Non-members get ErrNotFound.
func (s *Service) ProjectMembers(ctx context.Context, actorID, projectID string) (Membership, error) {
	role, shared, err := projectRole(ctx, s.db, actorID, projectID)
	if err != nil {
		return Membership{}, err
	}
	if role == "" {
		return Membership{}, ErrNotFound
	}
	m := Membership{ProjectID: projectID, Role: role}
	if !shared {
		var name, email string
		_ = s.db.QueryRowContext(ctx, `SELECT name, email FROM users WHERE id = ?`, actorID).Scan(&name, &email)
		m.OwnerID = actorID
		m.Members = []Member{{UserID: actorID, Name: name, Email: email, Role: RoleOwner, Via: []GroupRef{}}}
		m.Grants = []Grant{}
		return m, nil
	}
	if err := s.db.QueryRowContext(ctx, `SELECT owner_id FROM project_scopes WHERE project_id = ?`, projectID).Scan(&m.OwnerID); err != nil {
		return Membership{}, err
	}
	if m.Members, err = members(ctx, s.db, projectID); err != nil {
		return Membership{}, err
	}
	if m.Grants, err = projectGrants(ctx, s.db, projectID); err != nil {
		return Membership{}, err
	}
	// Name the groups each role comes from (the grants hold every group on the project).
	names := map[string]string{}
	for _, g := range m.Grants {
		names[g.GroupID] = g.Name
	}
	for i := range m.Members {
		for j := range m.Members[i].Via {
			m.Members[i].Via[j].Name = names[m.Members[i].Via[j].ID]
		}
	}
	return m, nil
}

// membershipTx runs fn in a transaction with the actor's role on the project and
// returns the audience (members before and after the change).
func (s *Service) membershipTx(ctx context.Context, actorID, projectID string, fn func(tx *sql.Tx, role string, shared bool) (MemberChange, error)) (MemberChange, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return MemberChange{}, err
	}
	defer tx.Rollback()
	ch, err := membershipIn(ctx, tx, actorID, projectID, fn)
	if err != nil {
		return MemberChange{}, err
	}
	if err := tx.Commit(); err != nil {
		return MemberChange{}, err
	}
	if s.observer != nil && len(ch.changes) > 0 {
		// Committed: tell observers even if the request was cancelled meanwhile.
		s.observer(context.WithoutCancel(ctx), ch.changes)
	}
	s.EmitHandOffs(context.WithoutCancel(ctx), ch.changes)
	return ch, nil
}

// membershipIn is membershipTx inside a transaction the caller owns and commits.
func membershipIn(ctx context.Context, tx *sql.Tx, actorID, projectID string, fn func(tx *sql.Tx, role string, shared bool) (MemberChange, error)) (MemberChange, error) {
	role, shared, err := projectRole(ctx, tx, actorID, projectID)
	if err != nil {
		return MemberChange{}, err
	}
	if role == "" {
		return MemberChange{}, ErrNotFound
	}
	before, err := scopeUsers(ctx, tx, ProjectScope(projectID))
	if err != nil {
		return MemberChange{}, err
	}
	ch, err := fn(tx, role, shared)
	if err != nil {
		return MemberChange{}, err
	}
	after, err := scopeUsers(ctx, tx, ProjectScope(projectID))
	if err != nil {
		return MemberChange{}, err
	}
	seen := map[string]bool{}
	for _, u := range append(append([]string{actorID}, before...), after...) {
		if !seen[u] {
			seen[u] = true
			ch.Audience = append(ch.Audience, u)
		}
	}
	return ch, nil
}

func memberRole(ctx context.Context, tx *sql.Tx, projectID, userID string) (string, error) {
	var role string
	err := tx.QueryRowContext(ctx, `SELECT role FROM project_members WHERE project_id = ? AND user_id = ?`, projectID, userID).Scan(&role)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return role, err
}

// AddMember shares a project with an existing account. The owner may grant any
// member role; an admin may add viewers and editors. Sharing a project for the
// first time creates its scope and relabels its history (see share).
func (s *Service) AddMember(ctx context.Context, actorID, projectID, targetID, role string) (MemberChange, error) {
	return s.AddMemberTree(ctx, actorID, projectID, targetID, role, TreeOptions{})
}

// AddMemberTree is AddMember that can also add the person to the project's
// sub-projects (share-sub-projects): on each one the actor may grant the role
// on, never lowering a role the person already holds there.
func (s *Service) AddMemberTree(ctx context.Context, actorID, projectID, targetID, role string, opts TreeOptions) (MemberChange, error) {
	if !ValidMemberRole(role) {
		return MemberChange{}, fmt.Errorf("%w: role must be viewer, editor or admin", ErrInvalidMember)
	}
	return s.membershipTree(ctx, actorID, projectID, opts, func(pid string, sub bool) func(*sql.Tx, string, bool) (MemberChange, error) {
		return s.addMember(ctx, actorID, pid, targetID, role, sub)
	})
}

// addMember is AddMember's change, run by membershipTx or membershipIn. On a
// sub-project (sub) an existing direct grant is raised to role, never lowered.
func (s *Service) addMember(ctx context.Context, actorID, projectID, targetID, role string, sub bool) func(tx *sql.Tx, actorRole string, shared bool) (MemberChange, error) {
	return func(tx *sql.Tx, actorRole string, shared bool) (MemberChange, error) {
		if !CanGrant(actorRole, role) {
			return MemberChange{}, ErrForbidden
		}
		if targetID == actorID {
			return MemberChange{}, fmt.Errorf("%w: you are already on this project", ErrInvalidMember)
		}
		if role == RoleAdmin {
			if isAgent, err := isAgentAccount(ctx, tx, targetID); err != nil {
				return MemberChange{}, err
			} else if isAgent {
				return MemberChange{}, fmt.Errorf("%w: agent accounts cannot be project admins", ErrInvalidMember)
			}
		}
		if sub {
			// Checked before sharing, so a refused sub-project stays unshared.
			if err := requireInDirectory(ctx, tx, projectID, targetID); err != nil {
				return MemberChange{}, err
			}
		}
		if !shared {
			if err := s.share(ctx, tx, actorID, projectID); err != nil {
				return MemberChange{}, err
			}
		}
		// A created workspace is a closed directory (workspaces design D4).
		if err := requireInDirectory(ctx, tx, projectID, targetID); err != nil {
			return MemberChange{}, err
		}
		existing, err := userGrant(ctx, tx, projectID, targetID)
		if err != nil {
			return MemberChange{}, err
		}
		if existing != "" && (!sub || !higherRole(role, existing)) {
			return MemberChange{}, ErrAlreadyMember
		}
		from, err := memberRole(ctx, tx, projectID, targetID)
		if err != nil {
			return MemberChange{}, err
		}
		if err := putUserGrant(ctx, tx, projectID, targetID, role, actorID, s.now().UnixMilli()); err != nil {
			return MemberChange{}, err
		}
		return s.recomputeFor(ctx, tx, actorID, projectID, targetID, from)
	}
}

// recomputeFor recomputes the project after a change to targetID's grants and
// reports targetID's effective role before (from) and after.
func (s *Service) recomputeFor(ctx context.Context, tx *sql.Tx, actorID, projectID, targetID, from string) (MemberChange, error) {
	re, err := s.recomputeProject(ctx, tx, actorID, projectID)
	if err != nil {
		return MemberChange{}, err
	}
	to, err := memberRole(ctx, tx, projectID, targetID)
	if err != nil {
		return MemberChange{}, err
	}
	return MemberChange{From: from, To: to, Unassigned: re.unassigned, changes: re.changes}, nil
}

// CanGrant reports whether a member with actorRole may add someone with role:
// the owner grants any member role, an admin viewers and editors.
func CanGrant(actorRole, role string) bool {
	switch actorRole {
	case RoleOwner:
		return ValidMemberRole(role)
	case RoleAdmin:
		return role == RoleViewer || role == RoleEditor
	}
	return false
}

// AddMemberTx is AddMember inside a transaction the caller owns, for project
// invite links (OpenSpec `project-invite-links`, design D3): the link's creator
// is the actor, so their current right to grant the role is checked at the
// moment the link is used, and a deleted project is refused with ErrNotFound.
// The caller commits and then wakes the returned audience.
func (s *Service) AddMemberTx(ctx context.Context, tx *sql.Tx, actorID, projectID, targetID, role string) (MemberChange, error) {
	if !ValidMemberRole(role) {
		return MemberChange{}, fmt.Errorf("%w: role must be viewer, editor or admin", ErrInvalidMember)
	}
	if _, live, err := projectStatus(ctx, tx, projectID); err != nil {
		return MemberChange{}, err
	} else if !live {
		return MemberChange{}, ErrNotFound
	}
	if targetID == actorID {
		return MemberChange{}, ErrAlreadyMember
	}
	return membershipIn(ctx, tx, actorID, projectID, s.addMember(ctx, actorID, projectID, targetID, role, false))
}

// ProjectStatus reports whether a project exists and is not deleted, whether it
// is shared, and the role actorID holds on it ("" for none). It never reveals
// the project's name; see ProjectName.
func (s *Service) ProjectStatus(ctx context.Context, actorID, projectID string) (live, shared bool, role string, err error) {
	if _, live, err = projectStatus(ctx, s.db, projectID); err != nil || !live {
		return false, false, "", err
	}
	role, shared, err = projectRole(ctx, s.db, actorID, projectID)
	return live, shared, role, err
}

// ProjectName returns the stored name of a live project, or ok false when the
// project does not exist or is deleted. The name may be ciphertext for an
// encrypted account's unshared project; callers show it through e2ee.Display.
func (s *Service) ProjectName(ctx context.Context, projectID string) (name string, ok bool, err error) {
	return projectStatus(ctx, s.db, projectID)
}

// projectStatus reads a project's name and whether it is live (it exists in
// some scope and its deleted_at is unset).
func projectStatus(ctx context.Context, q querier, projectID string) (string, bool, error) {
	rows, err := q.QueryContext(ctx, `SELECT field, value FROM scope_fields WHERE entity = 'project' AND entity_id = ? AND field IN ('name','deleted_at')`, projectID)
	if err != nil {
		return "", false, err
	}
	defer rows.Close()
	found, deleted := false, false
	name := ""
	for rows.Next() {
		var field, value string
		if err := rows.Scan(&field, &value); err != nil {
			return "", false, err
		}
		found = true
		switch field {
		case "name":
			_ = json.Unmarshal([]byte(value), &name)
		case "deleted_at":
			deleted = value != "null" && value != ""
		}
	}
	if err := rows.Err(); err != nil {
		return "", false, err
	}
	return name, found && !deleted, nil
}

// share creates the project's scope and moves the project, its tasks, sections,
// fields, and the tasks' comments and attachments from the owner's personal
// scope into it (design D2). Only scope labels change: seq, op_id and op content
// stay as they are, so the owner's devices keep their cursor. It refuses with
// ErrProjectIDConflict when another account's personal scope holds a project
// with the same id: whoever shared first would otherwise own both.
func (s *Service) share(ctx context.Context, tx *sql.Tx, ownerID, projectID string) error {
	personal, scope := PersonalScope(ownerID), ProjectScope(projectID)
	var others int
	if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM scope_fields WHERE entity = 'project' AND entity_id = ? AND scope_id LIKE 'user:%' AND scope_id != ?`,
		projectID, personal).Scan(&others); err != nil {
		return err
	}
	if others > 0 {
		return ErrProjectIDConflict
	}
	// Tasks, sections (board-view), fields, notes (notes-overview) and
	// routines (routines-shared) of the project move with it.
	rows, err := tx.QueryContext(ctx, `SELECT entity, entity_id, value FROM scope_fields WHERE scope_id = ? AND entity IN ('task','section','field','note','rule','form') AND field = 'project_id'`, personal)
	if err != nil {
		return err
	}
	type child struct{ entity, id string }
	var children []child
	for rows.Next() {
		var c child
		var value string
		if err := rows.Scan(&c.entity, &c.id, &value); err != nil {
			rows.Close()
			return err
		}
		if StringOf([]byte(value)) == projectID {
			children = append(children, c)
		}
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return err
	}
	relabel := func(entity, id string) error {
		if _, err := tx.ExecContext(ctx, `UPDATE op_scopes SET scope_id = ? WHERE scope_id = ? AND seq IN (SELECT seq FROM ops WHERE entity_id = ? AND entity = ?)`,
			scope, personal, id, entity); err != nil {
			return err
		}
		_, err := tx.ExecContext(ctx, `UPDATE scope_fields SET scope_id = ? WHERE scope_id = ? AND entity = ? AND entity_id = ?`, scope, personal, entity, id)
		return err
	}
	if err := relabel("project", projectID); err != nil {
		return err
	}
	for _, c := range children {
		if err := relabel(c.entity, c.id); err != nil {
			return err
		}
		if c.entity == "note" {
			// A note's attachments live in its scope (note-attachments D1).
			aids, err := childIDsWhere(ctx, tx, personal, "attachment", "note_id", c.id, false)
			if err != nil {
				return err
			}
			for _, aid := range aids {
				if err := relabel("attachment", aid); err != nil {
					return err
				}
			}
			// So do the comments on its passages (note-passage-comments D1).
			cids, err := childIDsWhere(ctx, tx, personal, "comment", "note_id", c.id, false)
			if err != nil {
				return err
			}
			for _, cid := range cids {
				if err := relabel("comment", cid); err != nil {
					return err
				}
			}
			continue
		}
		if c.entity != "task" {
			continue
		}
		// Comments live in their task's scope (comments-and-activity D1).
		cids, err := commentIDsOf(ctx, tx, personal, c.id)
		if err != nil {
			return err
		}
		for _, cid := range cids {
			if err := relabel("comment", cid); err != nil {
				return err
			}
		}
		// So do attachments (resolveAttachment); before harden-links-and-sharing
		// they stayed behind, out of the members' sight.
		aids, err := childIDsWhere(ctx, tx, personal, "attachment", "task_id", c.id, false)
		if err != nil {
			return err
		}
		for _, aid := range aids {
			if err := relabel("attachment", aid); err != nil {
				return err
			}
		}
		// And time entries (time-tracking D1).
		eids, err := childIDsWhere(ctx, tx, personal, "time_entry", "task_id", c.id, false)
		if err != nil {
			return err
		}
		for _, eid := range eids {
			if err := relabel("time_entry", eid); err != nil {
				return err
			}
		}
		// And habit tallies (habit-targets D2).
		tids, err := childIDsWhere(ctx, tx, personal, "habit_tally", "series_id", c.id, false)
		if err != nil {
			return err
		}
		for _, tid := range tids {
			if err := relabel("habit_tally", tid); err != nil {
				return err
			}
		}
	}
	now := s.now().UnixMilli()
	if _, err := tx.ExecContext(ctx, `INSERT INTO project_scopes(project_id, owner_id, created_at) VALUES(?,?,?)`, projectID, ownerID, now); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO project_members(project_id,user_id,role,added_by,created_at,backfill) VALUES(?,?,?,?,?,0)`,
		projectID, ownerID, RoleOwner, ownerID, now); err != nil {
		return err
	}
	return putUserGrant(ctx, tx, projectID, ownerID, RoleOwner, ownerID, now)
}

// SetMemberRole changes a member's role. The owner may change anyone but
// themselves; an admin may move viewers and editors between those two roles.
func (s *Service) SetMemberRole(ctx context.Context, actorID, projectID, targetID, role string) (MemberChange, error) {
	if !ValidMemberRole(role) {
		return MemberChange{}, fmt.Errorf("%w: role must be viewer, editor or admin (ownership moves by transfer)", ErrInvalidMember)
	}
	return s.membershipTx(ctx, actorID, projectID, func(tx *sql.Tx, actorRole string, _ bool) (MemberChange, error) {
		if actorRole != RoleOwner && actorRole != RoleAdmin {
			return MemberChange{}, ErrForbidden
		}
		current, err := memberRole(ctx, tx, projectID, targetID)
		if err != nil {
			return MemberChange{}, err
		}
		if current == "" {
			return MemberChange{}, fmt.Errorf("%w: member", ErrNotFound)
		}
		if current == RoleOwner {
			return MemberChange{}, ErrForbidden
		}
		if actorRole == RoleAdmin && (current == RoleAdmin || role == RoleAdmin) {
			return MemberChange{}, ErrForbidden
		}
		if role == RoleAdmin {
			if isAgent, err := isAgentAccount(ctx, tx, targetID); err != nil {
				return MemberChange{}, err
			} else if isAgent {
				return MemberChange{}, fmt.Errorf("%w: agent accounts cannot be project admins", ErrInvalidMember)
			}
		}
		direct, err := userGrant(ctx, tx, projectID, targetID)
		if err != nil {
			return MemberChange{}, err
		}
		if direct == role {
			return MemberChange{From: current, To: current}, nil
		}
		// The direct grant changes; a group may still give a higher role.
		if err := putUserGrant(ctx, tx, projectID, targetID, role, actorID, s.now().UnixMilli()); err != nil {
			return MemberChange{}, err
		}
		return s.recomputeFor(ctx, tx, actorID, projectID, targetID, current)
	})
}

// RemoveMember removes targetID from the project, or makes the actor leave when
// targetID is the actor. The owner cannot leave; admins remove viewers and
// editors; the owner removes anyone else. Project data is not touched, so the
// remaining members converge; the departed member's devices stop receiving the
// project and purge it when their next sync no longer lists it.
func (s *Service) RemoveMember(ctx context.Context, actorID, projectID, targetID string) (MemberChange, error) {
	return s.RemoveMemberTree(ctx, actorID, projectID, targetID, TreeOptions{})
}

// RemoveMemberTree is RemoveMember that can also remove the person's direct
// grant from the project's sub-projects (share-sub-projects), on each one the
// actor may remove it from. Access through a group stays.
func (s *Service) RemoveMemberTree(ctx context.Context, actorID, projectID, targetID string, opts TreeOptions) (MemberChange, error) {
	opts.KeepUnshared = false // removing never shares anything
	return s.membershipTree(ctx, actorID, projectID, opts, func(pid string, sub bool) func(*sql.Tx, string, bool) (MemberChange, error) {
		return s.removeMember(ctx, actorID, pid, targetID, sub)
	})
}

// removeMember is RemoveMember's change. On a sub-project (sub) a person
// without a direct grant there is left out of the answer.
func (s *Service) removeMember(ctx context.Context, actorID, projectID, targetID string, sub bool) func(tx *sql.Tx, actorRole string, shared bool) (MemberChange, error) {
	return func(tx *sql.Tx, actorRole string, shared bool) (MemberChange, error) {
		if sub {
			if !shared {
				return MemberChange{}, errNothingToDo
			}
			direct, err := userGrant(ctx, tx, projectID, targetID)
			if err != nil {
				return MemberChange{}, err
			}
			if direct == "" {
				return MemberChange{}, errNothingToDo
			}
		}
		if targetID == actorID {
			if actorRole == RoleOwner {
				return MemberChange{}, ErrOwnerMustTransfer
			}
		} else {
			if actorRole != RoleOwner && actorRole != RoleAdmin {
				return MemberChange{}, ErrForbidden
			}
		}
		if !shared {
			return MemberChange{}, fmt.Errorf("%w: member", ErrNotFound)
		}
		current, err := memberRole(ctx, tx, projectID, targetID)
		if err != nil {
			return MemberChange{}, err
		}
		if current == "" {
			return MemberChange{}, fmt.Errorf("%w: member", ErrNotFound)
		}
		if targetID != actorID && actorRole == RoleAdmin && (current == RoleAdmin || current == RoleOwner) {
			return MemberChange{}, ErrForbidden
		}
		// The direct grant goes; a member through a group stays one with the
		// group's role until removed from the group (workspaces design D3).
		if _, err := tx.ExecContext(ctx, `DELETE FROM project_grants WHERE project_id = ? AND subject_kind = 'user' AND subject_id = ?`, projectID, targetID); err != nil {
			return MemberChange{}, err
		}
		return s.recomputeFor(ctx, tx, actorID, projectID, targetID, current)
	}
}

// unassignDeparted writes, inside the membership transaction, an
// `assignee_id = null` op with device "server" for every task of the project
// currently assigned to the departed user (task-assignment design D3). A
// rotating recurring task they held is handed to the next person of its
// rotation instead, and the departed user is removed from every rotation in
// the project (chore-rotation D4). The ops are ordinary log entries authored
// by the actor, so every member's devices receive them on their next pull and
// converge without client logic. Each op is stamped with server time, or just
// after the value it replaces when that value carries a (clamped) future
// timestamp, so the repair always wins on the server; assignments to the
// departed user that arrive later are refused by Apply with reason
// not_a_member. It returns the tasks the departed user held.
func (s *Service) unassignDeparted(ctx context.Context, tx *sql.Tx, actorID, projectID, departed string) ([]string, []Change, error) {
	scope := ProjectScope(projectID)
	remaining, err := projectMemberSet(ctx, tx, projectID)
	if err != nil {
		return nil, nil, err
	}
	delete(remaining, departed)
	writes, held, err := departureRepairs(ctx, tx, scope, departed, remaining)
	if err != nil || len(writes) == 0 {
		return nil, nil, err
	}
	nowMs := s.now().UnixMilli()
	tracker := newChangeTracker(actorID)
	for _, w := range writes {
		op := Op{ID: ids.New(), Entity: "task", EntityID: w.task, Field: w.field, Value: w.value,
			TS: s.ServerTSAt(max(nowMs, w.ts+1)), Device: ServerDevice}
		if _, err := writeOp(ctx, tx, actorID, op, scope, nowMs, tracker); err != nil {
			return nil, nil, err
		}
	}
	return held, tracker.changes(), nil
}

// TransferOwnership makes an existing member the owner; the previous owner
// becomes an admin. Only the owner may transfer.
func (s *Service) TransferOwnership(ctx context.Context, actorID, projectID, targetID string) (MemberChange, error) {
	return s.membershipTx(ctx, actorID, projectID, func(tx *sql.Tx, actorRole string, shared bool) (MemberChange, error) {
		if actorRole != RoleOwner {
			return MemberChange{}, ErrForbidden
		}
		if targetID == actorID {
			return MemberChange{}, fmt.Errorf("%w: you already own this project", ErrInvalidMember)
		}
		current := ""
		if shared {
			var err error
			if current, err = memberRole(ctx, tx, projectID, targetID); err != nil {
				return MemberChange{}, err
			}
		}
		if current == "" {
			return MemberChange{}, fmt.Errorf("%w: the new owner must be a member of the project", ErrInvalidMember)
		}
		now := s.now().UnixMilli()
		if err := putUserGrant(ctx, tx, projectID, actorID, RoleAdmin, actorID, now); err != nil {
			return MemberChange{}, err
		}
		if err := putUserGrant(ctx, tx, projectID, targetID, RoleOwner, actorID, now); err != nil {
			return MemberChange{}, err
		}
		if _, err := tx.ExecContext(ctx, `UPDATE project_scopes SET owner_id = ? WHERE project_id = ?`, targetID, projectID); err != nil {
			return MemberChange{}, err
		}
		return s.recomputeFor(ctx, tx, actorID, projectID, targetID, current)
	})
}

// ProjectAccess is the caller's role on one shared project and its owner.
type ProjectAccess struct {
	Role    string
	OwnerID string
}

// SharedProjects maps every shared project the user belongs to onto their role
// and the owner (REST collections and the export annotate projects with it).
func (s *Service) SharedProjects(ctx context.Context, userID string) (map[string]ProjectAccess, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT m.project_id, m.role, p.owner_id FROM project_members m
		JOIN project_scopes p ON p.project_id = m.project_id WHERE m.user_id = ?`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]ProjectAccess{}
	for rows.Next() {
		var pid string
		var a ProjectAccess
		if err := rows.Scan(&pid, &a.Role, &a.OwnerID); err != nil {
			return nil, err
		}
		out[pid] = a
	}
	return out, rows.Err()
}
