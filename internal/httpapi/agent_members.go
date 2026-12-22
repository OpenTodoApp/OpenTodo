package httpapi

import (
	"context"
	"errors"
	"net/mail"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/auth"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// memberTools serves the agent member management tools over the same sync
// methods and effects as the project member REST routes: the caller's project
// role is checked first, per-person failures are reported in the batch result,
// and projects, sub-projects, audit and device wakeups behave as in the app.
type memberTools struct{ s *Server }

// errMemberAmbiguous marks a name shared by several accounts.
var errMemberAmbiguous = errors.New("several accounts have that name")

// memberToolErr maps the sync package's membership errors onto tool errors.
func memberToolErr(err error) error {
	switch {
	case errors.Is(err, opsync.ErrNotFound):
		msg := "project not found"
		if strings.HasSuffix(err.Error(), ": member") {
			msg = "member not found"
		}
		return &agenttools.ToolError{Code: "not_found", Message: msg}
	case errors.Is(err, opsync.ErrForbidden):
		return &agenttools.ToolError{Code: "forbidden", Message: "your role on this project does not allow this change"}
	case errors.Is(err, opsync.ErrOwnerMustTransfer):
		return &agenttools.ToolError{Code: "owner_must_transfer", Message: "the owner cannot leave the project; transfer ownership to another member first"}
	case errors.Is(err, opsync.ErrAlreadyMember):
		return &agenttools.ToolError{Code: "already_member", Message: "this account is already a member of the project"}
	case errors.Is(err, opsync.ErrProjectIDConflict):
		return &agenttools.ToolError{Code: "project_id_conflict", Message: "this project cannot be shared because another account has a project with the same id; duplicate it and share the copy"}
	case errors.Is(err, opsync.ErrNotInWorkspace):
		return &agenttools.ToolError{Code: "not_in_workspace", Message: "this account is not a member of the project's workspace; ask the workspace owner to add them first"}
	case errors.Is(err, opsync.ErrInvalidMember):
		return &agenttools.ToolError{Code: "invalid_input", Message: strings.TrimPrefix(err.Error(), opsync.ErrInvalidMember.Error()+": ")}
	}
	return err
}

// memberDirectory resolves member references against registered accounts.
type memberDirectory struct {
	users []auth.AdminUser
	byID  map[string]auth.AdminUser
}

func (s *Server) memberDirectory(ctx context.Context) (*memberDirectory, error) {
	users, err := s.auth.ListUsers(ctx)
	if err != nil {
		return nil, err
	}
	d := &memberDirectory{users: users, byID: map[string]auth.AdminUser{}}
	for _, u := range users {
		d.byID[u.ID] = u
	}
	return d, nil
}

func userOut(u auth.AdminUser) *auth.User {
	return &auth.User{ID: u.ID, Email: u.Email, Name: u.Name, Role: u.Role}
}

// resolve finds one active registered account by user_id (also accepting an
// email or exact name there), email, or exact name.
func (d *memberDirectory) resolve(ctx context.Context, s *Server, actorID string, req agenttools.MemberRequest) (*auth.User, error) {
	if req.Email != "" {
		email := strings.ToLower(strings.TrimSpace(req.Email))
		if _, err := mail.ParseAddress(email); err != nil || len(email) > 320 {
			return nil, &agenttools.ToolError{Code: "invalid_input", Message: "email: enter one valid address"}
		}
		u, err := s.lookupInvitee(ctx, email)
		if err != nil {
			return nil, err
		}
		if u == nil || !d.active(u.ID) {
			return nil, &agenttools.ToolError{Code: "not_found", Message: "no registered account with that email"}
		}
		return u, nil
	}
	if req.Name != "" {
		return d.byName(req.Name)
	}
	ref := strings.TrimSpace(req.UserID)
	if ref == "" {
		return nil, &agenttools.ToolError{Code: "invalid_input", Message: "member: give a user_id, email or name"}
	}
	if ref == "me" {
		u, err := s.auth.UserByID(ctx, actorID)
		if err != nil || u == nil {
			return nil, &agenttools.ToolError{Code: "not_found", Message: "your account was not found"}
		}
		return u, nil
	}
	if u, ok := d.byID[ref]; ok {
		if u.Status != auth.StatusActive {
			return nil, &agenttools.ToolError{Code: "not_found", Message: "no registered account with that id"}
		}
		return userOut(u), nil
	}
	if strings.Contains(ref, "@") {
		email := strings.ToLower(ref)
		if u, err := s.lookupInvitee(ctx, email); err != nil {
			return nil, err
		} else if u != nil && d.active(u.ID) {
			return u, nil
		}
	}
	if u, err := d.byName(ref); err == nil {
		return u, nil
	} else if te, ok := errors.AsType[*agenttools.ToolError](err); ok && te.Code == "invalid_input" {
		return nil, err
	}
	return nil, &agenttools.ToolError{Code: "not_found", Message: "no registered account matches that user_id, email or name"}
}

func (d *memberDirectory) active(id string) bool {
	u, ok := d.byID[id]
	return ok && u.Status == auth.StatusActive
}

func (d *memberDirectory) byName(name string) (*auth.User, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return nil, &agenttools.ToolError{Code: "invalid_input", Message: "name: must not be empty"}
	}
	var found []auth.AdminUser
	for _, u := range d.users {
		if u.Status == auth.StatusActive && strings.EqualFold(strings.TrimSpace(u.Name), name) {
			found = append(found, u)
		}
	}
	switch len(found) {
	case 0:
		return nil, &agenttools.ToolError{Code: "not_found", Message: "no registered account with that name"}
	case 1:
		return userOut(found[0]), nil
	default:
		return nil, &agenttools.ToolError{Code: "invalid_input", Message: "several accounts have that name; use an email or account id"}
	}
}

// memberAddable refuses another account's agent account: only its owner may add it.
func (s *Server) memberAddable(ctx context.Context, actorID string, target *auth.User) error {
	owner, err := s.auth.AgentOwnerID(ctx, target.ID)
	switch {
	case errors.Is(err, auth.ErrNotFound), err == nil && owner == actorID:
		return nil
	case err != nil:
		return err
	default:
		return &agenttools.ToolError{Code: "not_found", Message: "no registered account with that user_id, email or name"}
	}
}

func memberInput(req agenttools.MemberRequest) string {
	switch {
	case req.Email != "":
		return req.Email
	case req.Name != "":
		return req.Name
	default:
		return req.UserID
	}
}

func memberFailure(req agenttools.MemberRequest, target *auth.User, err error) agenttools.MemberOutcome {
	out := agenttools.MemberOutcome{OK: false, Input: memberInput(req)}
	if target != nil {
		out.UserID, out.Name, out.Email = target.ID, target.Name, target.Email
	}
	var te *agenttools.ToolError
	switch {
	case errors.As(err, &te):
		out.Error, out.Message = te.Code, te.Message
	case errors.Is(err, auth.ErrNotFound):
		out.Error, out.Message = "user_not_found", "no registered account matches that user_id, email or name"
	default:
		out.Error, out.Message = "failed", "the change was not applied"
	}
	return out
}

func memberOutcome(target *auth.User, req agenttools.MemberRequest, status, previous string) agenttools.MemberOutcome {
	return agenttools.MemberOutcome{OK: true, UserID: target.ID, Name: target.Name, Email: target.Email,
		Role: req.Role, PreviousRole: previous, Status: status, Input: memberInput(req)}
}

func (m memberTools) manage(ctx context.Context, actorID, projectID string) (opsync.Membership, error) {
	ms, err := m.s.sync.ProjectMembers(ctx, actorID, projectID)
	if err != nil {
		return ms, memberToolErr(err)
	}
	if ms.Role != opsync.RoleOwner && ms.Role != opsync.RoleAdmin {
		return ms, &agenttools.ToolError{Code: "forbidden", Message: "your role on this project does not allow this change"}
	}
	return ms, nil
}

// AddMembers adds registered accounts directly as members (no invitation: the
// caller named the account), with the same role and sub-project rules as REST.
func (m memberTools) AddMembers(ctx context.Context, c agenttools.Caller, projectID string, reqs []agenttools.MemberRequest, subprojects bool) ([]agenttools.MemberOutcome, error) {
	s := m.s
	ms, err := m.manage(ctx, c.UserID, projectID)
	if err != nil {
		return nil, err
	}
	if len(ms.Members) <= 1 {
		on, err := s.encryptionEnabled(ctx, c.UserID)
		if err != nil {
			return nil, err
		}
		if on {
			return nil, &agenttools.ToolError{Code: "encryption_enabled", Message: "sharing is not available for accounts with end-to-end encryption yet"}
		}
	}
	opts, err := s.treeOptions(ctx, c.UserID, subprojects)
	if err != nil {
		return nil, err
	}
	dir, err := s.memberDirectory(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]agenttools.MemberOutcome, 0, len(reqs))
	for _, req := range reqs {
		if !opsync.ValidMemberRole(req.Role) {
			out = append(out, memberFailure(req, nil, &agenttools.ToolError{Code: "invalid_input", Message: "role must be viewer, editor or admin"}))
			continue
		}
		target, err := dir.resolve(ctx, s, c.UserID, req)
		if err != nil {
			out = append(out, memberFailure(req, nil, err))
			continue
		}
		if err := s.memberAddable(ctx, c.UserID, target); err != nil {
			out = append(out, memberFailure(req, target, err))
			continue
		}
		if err := s.ownAgentJoinsWorkspaceCore(ctx, c.UserID, projectID, target.ID); err != nil {
			out = append(out, memberFailure(req, target, err))
			continue
		}
		ch, err := s.sync.AddMemberTree(ctx, c.UserID, projectID, target.ID, req.Role, opts)
		if err != nil {
			out = append(out, memberFailure(req, target, memberToolErr(err)))
			continue
		}
		s.audit.Record(ctx, audit.ProjectMemberAdded(c.UserID, target.ID, projectID, req.Role))
		s.dropInvitations(ctx, auth.InvitationProject, projectID, target.ID)
		s.recordSubprojectAdds(ctx, c.UserID, target.ID, req.Role, ch.Subprojects)
		s.memberEffects(ctx, c.UserID, target.ID, projectID, ch)
		o := memberOutcome(target, req, "added", "")
		o.Subprojects = ch.Subprojects
		out = append(out, o)
	}
	return out, nil
}

// UpdateMembers changes roles with SetMemberRole's rules (owner any member
// role, admin viewers and editors, never the owner).
func (m memberTools) UpdateMembers(ctx context.Context, c agenttools.Caller, projectID string, reqs []agenttools.MemberRequest) ([]agenttools.MemberOutcome, error) {
	s := m.s
	if _, err := m.manage(ctx, c.UserID, projectID); err != nil {
		return nil, err
	}
	dir, err := s.memberDirectory(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]agenttools.MemberOutcome, 0, len(reqs))
	for _, req := range reqs {
		if !opsync.ValidMemberRole(req.Role) {
			out = append(out, memberFailure(req, nil, &agenttools.ToolError{Code: "invalid_input", Message: "role must be viewer, editor or admin"}))
			continue
		}
		target, err := dir.resolve(ctx, s, c.UserID, req)
		if err != nil {
			out = append(out, memberFailure(req, nil, err))
			continue
		}
		ch, err := s.sync.SetMemberRole(ctx, c.UserID, projectID, target.ID, req.Role)
		if err != nil {
			out = append(out, memberFailure(req, target, memberToolErr(err)))
			continue
		}
		s.memberEffects(ctx, c.UserID, target.ID, projectID, ch)
		status := "updated"
		if ch.From == ch.To {
			status = "unchanged"
		}
		o := memberOutcome(target, req, status, ch.From)
		o.Role = ch.To
		out = append(out, o)
	}
	return out, nil
}

// RemoveMembers removes members with RemoveMemberTree's rules, including
// leaving oneself; the owner cannot leave (transfer first).
func (m memberTools) RemoveMembers(ctx context.Context, c agenttools.Caller, projectID string, reqs []agenttools.MemberRequest, subprojects bool) ([]agenttools.MemberOutcome, error) {
	s := m.s
	ms, err := s.sync.ProjectMembers(ctx, c.UserID, projectID)
	if err != nil {
		return nil, memberToolErr(err)
	}
	dir, err := s.memberDirectory(ctx)
	if err != nil {
		return nil, err
	}
	if ms.Role != opsync.RoleOwner && ms.Role != opsync.RoleAdmin {
		// A viewer or editor may only remove themselves (leave).
		for _, req := range reqs {
			t, err := dir.resolve(ctx, s, c.UserID, req)
			if err != nil || t.ID != c.UserID {
				return nil, &agenttools.ToolError{Code: "forbidden", Message: "your role on this project does not allow this change"}
			}
		}
	}
	opts := opsync.TreeOptions{Subprojects: subprojects}
	out := make([]agenttools.MemberOutcome, 0, len(reqs))
	for _, req := range reqs {
		target, err := dir.resolve(ctx, s, c.UserID, req)
		if err != nil {
			out = append(out, memberFailure(req, nil, err))
			continue
		}
		ch, err := s.sync.RemoveMemberTree(ctx, c.UserID, projectID, target.ID, opts)
		if err != nil {
			out = append(out, memberFailure(req, target, memberToolErr(err)))
			continue
		}
		s.memberEffects(ctx, c.UserID, target.ID, projectID, ch)
		o := memberOutcome(target, req, "removed", ch.From)
		o.Role = ""
		o.Subprojects = ch.Subprojects
		out = append(out, o)
	}
	return out, nil
}

// ownAgentJoinsWorkspaceCore adds the caller's own agent account to the
// project's created workspace when it is not there yet (issue #2993), as the
// REST add route does.
func (s *Server) ownAgentJoinsWorkspaceCore(ctx context.Context, actorID, projectID, targetID string) error {
	owner, err := s.auth.AgentOwnerID(ctx, targetID)
	if errors.Is(err, auth.ErrNotFound) || (err == nil && owner != actorID) {
		return nil
	} else if err != nil {
		return err
	}
	ws, err := s.sync.ClosedWorkspaceOf(ctx, projectID)
	if err != nil || ws == "" {
		return err
	}
	ch, err := s.sync.AddWorkspaceMember(ctx, actorID, ws, targetID, opsync.WorkspaceMember)
	switch {
	case errors.Is(err, opsync.ErrAlreadyMember), errors.Is(err, opsync.ErrForbidden), errors.Is(err, opsync.ErrNotFound):
		return nil
	case err != nil:
		return err
	}
	s.audit.Record(ctx, audit.WorkspaceMemberAdded(actorID, targetID, ws, opsync.WorkspaceMember))
	s.dropInvitations(ctx, auth.InvitationWorkspace, ws, targetID)
	s.sync.NotifyMembership(ch.Audience)
	return nil
}
