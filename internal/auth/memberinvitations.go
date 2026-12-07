package auth

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Membership invitations (OpenSpec change member-add-consent): adding by email
// someone the adder shares nothing with stores an invitation that the person
// accepts or declines in the app. Like project invite links they are
// server-side account data, never ops; the membership itself is written by
// the sync package when the invitee accepts, with the inviter as the actor.

// Invitation kinds: what an invitation's target id names.
const (
	InvitationProject   = "project"
	InvitationWorkspace = "workspace"
)

// MemberInvitationTTL is how long an invitation stays open, and how long a
// declined one keeps the person from being asked again.
const MemberInvitationTTL = 14 * 24 * time.Hour

// MaxOpenMemberInvitations bounds the open invitations of one project or workspace.
const MaxOpenMemberInvitations = 50

// ErrInvitationLimit: the target already has MaxOpenMemberInvitations open.
var ErrInvitationLimit = fmt.Errorf("at most %d open invitations per project or workspace", MaxOpenMemberInvitations)

// PendingMember is an owner's or admin's view of an open invitation. It never
// says whether the address belongs to an account (design D2).
type PendingMember struct {
	ID        string `json:"id"`
	Email     string `json:"email"`
	Role      string `json:"role"`
	InvitedBy string `json:"invitedBy"`
	CreatedAt int64  `json:"createdAt"`
	ExpiresAt int64  `json:"expiresAt"`
}

// MemberInvitation is an open invitation as its invitee sees it.
type MemberInvitation struct {
	ID          string `json:"id"`
	Kind        string `json:"kind"`
	TargetID    string `json:"targetId"`
	Role        string `json:"role"`
	InviterID   string `json:"inviterId"`
	InviterName string `json:"inviterName"`
	CreatedAt   int64  `json:"createdAt"`
	ExpiresAt   int64  `json:"expiresAt"`
	// InviteeID is the invited account, empty for a placeholder.
	InviteeID string `json:"-"`
	// Subprojects are the sub-projects the inviter included when inviting:
	// accepting also adds the person to those still under the project, with
	// the inviter's rights at that moment (share-sub-projects D4). Sub-projects
	// added later stay private. Nil is the project alone.
	Subprojects []string `json:"-"`
}

// InviteOutcome says what InviteMember did.
type InviteOutcome int

const (
	// InviteCreated: a new open invitation was stored.
	InviteCreated InviteOutcome = iota
	// InviteRefreshed: an open invitation for the address existed; its role
	// and inviter were updated.
	InviteRefreshed
	// InviteDeclined: the person declined an earlier invitation that has not
	// expired yet, so nothing was stored.
	InviteDeclined
	// InviteAddressed: the open invitation for the address was a placeholder
	// and the address now names an account (it signed up, signed on, or
	// confirmed its address since). The invitation now goes to that account,
	// keeping its dates, and the caller announces it as a new one (#2174).
	InviteAddressed
)

// InviteMember stores an invitation to targetID of kind for email on behalf
// of inviterID. invitee is the account with that address, or nil: the row is
// then a placeholder that nobody can answer. The caller has checked the
// inviter's rights and the role.
func (s *Service) InviteMember(ctx context.Context, kind, targetID, inviterID string, invitee *User, email, role string) (*MemberInvitation, InviteOutcome, error) {
	return s.InviteMemberTree(ctx, kind, targetID, inviterID, invitee, email, role, nil)
}

// InviteMemberTree is InviteMember for a project invitation that includes the
// listed sub-projects (share-sub-projects D4). A refreshed invitation takes
// the latest list, like its role. A workspace invitation never has one.
func (s *Service) InviteMemberTree(ctx context.Context, kind, targetID, inviterID string, invitee *User, email, role string, subprojects []string) (*MemberInvitation, InviteOutcome, error) {
	email = normalizeEmail(email)
	if kind != InvitationProject {
		subprojects = nil
	}
	subs := sql.NullString{}
	if subprojects != nil {
		raw, err := json.Marshal(subprojects)
		if err != nil {
			return nil, 0, err
		}
		subs = sql.NullString{String: string(raw), Valid: true}
	}
	inviteeID := sql.NullString{}
	if invitee != nil {
		inviteeID = sql.NullString{String: invitee.ID, Valid: true}
	}
	now := s.clock()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, 0, err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `DELETE FROM member_invitations WHERE kind = ? AND target_id = ? AND email = ? AND expires_at <= ?`,
		kind, targetID, email, now.UnixMilli()); err != nil {
		return nil, 0, err
	}
	inv := &MemberInvitation{Kind: kind, TargetID: targetID, Role: role, InviterID: inviterID, InviteeID: inviteeID.String, Subprojects: subprojects}
	var declined sql.NullInt64
	var stored sql.NullString
	err = tx.QueryRowContext(ctx, `SELECT id, created_at, expires_at, declined_at, invitee_id FROM member_invitations WHERE kind = ? AND target_id = ? AND email = ?`,
		kind, targetID, email).Scan(&inv.ID, &inv.CreatedAt, &inv.ExpiresAt, &declined, &stored)
	switch {
	case err == nil && declined.Valid:
		return inv, InviteDeclined, nil
	case err == nil && !stored.Valid && inviteeID.Valid:
		// Nobody was told about the placeholder: it becomes the account's
		// invitation and is announced. Its dates stay, exactly as for a
		// refresh, so the pending list owners and admins see never shows that
		// the address has gained an account (member-add-consent D2).
		if _, err := tx.ExecContext(ctx, `UPDATE member_invitations SET role = ?, inviter_id = ?, invitee_id = ?, subproject_ids = ? WHERE id = ?`,
			role, inviterID, inviteeID, subs, inv.ID); err != nil {
			return nil, 0, err
		}
		return inv, InviteAddressed, tx.Commit()
	case err == nil:
		if _, err := tx.ExecContext(ctx, `UPDATE member_invitations SET role = ?, inviter_id = ?, invitee_id = ?, subproject_ids = ? WHERE id = ?`,
			role, inviterID, inviteeID, subs, inv.ID); err != nil {
			return nil, 0, err
		}
		return inv, InviteRefreshed, tx.Commit()
	case !errors.Is(err, sql.ErrNoRows):
		return nil, 0, err
	}
	var open int
	if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM member_invitations WHERE kind = ? AND target_id = ? AND declined_at IS NULL AND expires_at > ?`,
		kind, targetID, now.UnixMilli()).Scan(&open); err != nil {
		return nil, 0, err
	}
	if open >= MaxOpenMemberInvitations {
		return nil, 0, ErrInvitationLimit
	}
	inv.ID, inv.CreatedAt, inv.ExpiresAt = ids.New(), now.UnixMilli(), now.Add(MemberInvitationTTL).UnixMilli()
	if _, err := tx.ExecContext(ctx, `INSERT INTO member_invitations(id, kind, target_id, inviter_id, invitee_id, email, role, created_at, expires_at, subproject_ids)
		VALUES(?,?,?,?,?,?,?,?,?,?)`, inv.ID, kind, targetID, inviterID, inviteeID, email, role, inv.CreatedAt, inv.ExpiresAt, subs); err != nil {
		return nil, 0, err
	}
	return inv, InviteCreated, tx.Commit()
}

// PendingMembers lists the open invitations of one project or workspace,
// oldest first, placeholders included.
func (s *Service) PendingMembers(ctx context.Context, kind, targetID string) ([]PendingMember, error) {
	return store.AppendRows(ctx, s.db, []PendingMember{}, func(row store.Scanner) (PendingMember, error) {
		var p PendingMember
		err := row.Scan(&p.ID, &p.Email, &p.Role, &p.InvitedBy, &p.CreatedAt, &p.ExpiresAt)
		return p, err
	}, `SELECT id, email, role, inviter_id, created_at, expires_at FROM member_invitations
		WHERE kind = ? AND target_id = ? AND declined_at IS NULL AND expires_at > ? ORDER BY created_at, email`, kind, targetID, s.clock().UnixMilli())
}

const invitationColumns = `i.id, i.kind, i.target_id, i.role, i.inviter_id, COALESCE(u.name, ''), i.created_at, i.expires_at, COALESCE(i.invitee_id, ''), i.subproject_ids`

func scanInvitation(sc interface{ Scan(...any) error }) (*MemberInvitation, error) {
	var inv MemberInvitation
	var subs sql.NullString
	err := sc.Scan(&inv.ID, &inv.Kind, &inv.TargetID, &inv.Role, &inv.InviterID, &inv.InviterName, &inv.CreatedAt, &inv.ExpiresAt, &inv.InviteeID, &subs)
	if err == nil && subs.Valid {
		err = json.Unmarshal([]byte(subs.String), &inv.Subprojects)
	}
	return &inv, err
}

// MemberInvitations lists the open invitations sent to userID, newest first.
func (s *Service) MemberInvitations(ctx context.Context, userID string) ([]MemberInvitation, error) {
	return store.AppendRows(ctx, s.db, []MemberInvitation{}, func(row store.Scanner) (MemberInvitation, error) {
		inv, err := scanInvitation(row)
		if err != nil {
			return MemberInvitation{}, err
		}
		return *inv, nil
	}, `SELECT `+invitationColumns+` FROM member_invitations i JOIN users u ON u.id = i.inviter_id
		WHERE i.invitee_id = ? AND i.declined_at IS NULL AND i.expires_at > ? ORDER BY i.created_at DESC, i.id`, userID, s.clock().UnixMilli())
}

// MemberInvitationFor returns userID's open invitation id, or ErrNotFound.
func (s *Service) MemberInvitationFor(ctx context.Context, userID, id string) (*MemberInvitation, error) {
	inv, err := scanInvitation(s.db.QueryRowContext(ctx, `SELECT `+invitationColumns+` FROM member_invitations i JOIN users u ON u.id = i.inviter_id
		WHERE i.id = ? AND i.invitee_id = ? AND i.declined_at IS NULL AND i.expires_at > ?`, id, userID, s.clock().UnixMilli()))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return inv, err
}

// InviterActive reports whether an invitation's inviter may still act: the
// account exists and is not deactivated.
func (s *Service) InviterActive(ctx context.Context, inviterID string) (bool, error) {
	off, err := s.isDeactivated(ctx, s.db, inviterID)
	return !off, err
}

// DeleteMemberInvitation removes an invitation (accepted, or found stale).
func (s *Service) DeleteMemberInvitation(ctx context.Context, id string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM member_invitations WHERE id = ?`, id)
	return err
}

// DeclineMemberInvitation marks userID's open invitation id declined; it stays
// stored until it expires so the person is not asked again meanwhile.
func (s *Service) DeclineMemberInvitation(ctx context.Context, userID, id string) (*MemberInvitation, error) {
	inv, err := s.MemberInvitationFor(ctx, userID, id)
	if err != nil {
		return nil, err
	}
	res, err := s.db.ExecContext(ctx, `UPDATE member_invitations SET declined_at = ? WHERE id = ? AND declined_at IS NULL`, s.clock().UnixMilli(), id)
	if err != nil {
		return nil, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil, ErrNotFound
	}
	return inv, nil
}

// CancelMemberInvitation deletes the open invitation id of one project or
// workspace and returns it, or ErrNotFound.
func (s *Service) CancelMemberInvitation(ctx context.Context, kind, targetID, id string) (*MemberInvitation, error) {
	inv, err := scanInvitation(s.db.QueryRowContext(ctx, `SELECT `+invitationColumns+` FROM member_invitations i LEFT JOIN users u ON u.id = i.inviter_id
		WHERE i.id = ? AND i.kind = ? AND i.target_id = ? AND i.declined_at IS NULL AND i.expires_at > ?`, id, kind, targetID, s.clock().UnixMilli()))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	res, err := s.db.ExecContext(ctx, `DELETE FROM member_invitations WHERE id = ? AND declined_at IS NULL`, id)
	if err != nil {
		return nil, err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return nil, ErrNotFound
	}
	return inv, nil
}

// PruneMemberInvitations deletes expired invitations, declined ones included
// (run with the hourly pruner).
func (s *Service) PruneMemberInvitations(ctx context.Context) (int64, error) {
	res, err := s.db.ExecContext(ctx, `DELETE FROM member_invitations WHERE expires_at <= ?`, s.clock().UnixMilli())
	if err != nil {
		return 0, err
	}
	return res.RowsAffected()
}
