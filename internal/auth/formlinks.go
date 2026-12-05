package auth

import (
	"context"
	"crypto/subtle"
	"database/sql"
	"errors"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// Form links (OpenSpec change `desk-forms`, design D4): the revocable public
// link of a desk's request form. Server-side data like public links: never
// ops, never synced, only a hash of the secret stored. A form has at most one
// active link; creating one revokes the one before.

// FormLinkSecretPrefix marks form link secrets.
const FormLinkSecretPrefix = "otf_"

// formLinkSecretLen is the prefix and 32 random bytes in unpadded base64url.
const formLinkSecretLen = len(FormLinkSecretPrefix) + 43

// ErrFormLinkInvalid covers every unusable form link secret.
var ErrFormLinkInvalid = errors.New("this form is no longer available")

// FormLink is a manager's view of a form's link. It never carries the secret.
type FormLink struct {
	ID         string `json:"id"`
	FormID     string `json:"formId"`
	ProjectID  string `json:"projectId"`
	CreatedBy  string `json:"createdBy"`
	CreatedAt  int64  `json:"createdAt"`
	LastUsedAt *int64 `json:"lastUsedAt"`
}

// ResolvedFormLink is an active link found by its secret, with the creator's
// state for the use-time checks. Never sent to a visitor.
type ResolvedFormLink struct {
	FormLink
	CreatorDeactivated bool
}

// CreateFormLink revokes the form's active link, if any, and mints a new one
// (the caller checked that creator manages the form's desk). The secret is
// returned once.
func (s *Service) CreateFormLink(ctx context.Context, creator *User, formID, projectID string) (*FormLink, string, error) {
	now := s.clock().UnixMilli()
	l := &FormLink{ID: ids.New(), FormID: formID, ProjectID: projectID, CreatedBy: creator.ID, CreatedAt: now}
	secret := FormLinkSecretPrefix + ids.Secret(32)
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, "", err
	}
	defer tx.Rollback()
	if err := revokeFormLinkTx(ctx, tx, s, creator.ID, formID, now); err != nil && !errors.Is(err, ErrNotFound) {
		return nil, "", err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO form_links(id,token_hash,form_id,project_id,created_by,created_at) VALUES(?,?,?,?,?,?)`,
		l.ID, hashToken(secret), formID, projectID, creator.ID, now); err != nil {
		return nil, "", err
	}
	if err := s.audit.RecordTx(ctx, tx, audit.FormLinkCreated(creator.ID, l.ID, formID, projectID)); err != nil {
		return nil, "", err
	}
	if err := tx.Commit(); err != nil {
		return nil, "", err
	}
	return l, secret, nil
}

// ActiveFormLink returns a form's active link, or ErrNotFound.
func (s *Service) ActiveFormLink(ctx context.Context, formID string) (*FormLink, error) {
	var l FormLink
	err := s.db.QueryRowContext(ctx, `SELECT id, form_id, project_id, created_by, created_at, last_used_at FROM form_links
		WHERE form_id = ? AND revoked_at IS NULL`, formID).Scan(&l.ID, &l.FormID, &l.ProjectID, &l.CreatedBy, &l.CreatedAt, &l.LastUsedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &l, nil
}

// RevokeFormLink revokes a form's active link; ErrNotFound when it has none.
func (s *Service) RevokeFormLink(ctx context.Context, actorID, formID string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := revokeFormLinkTx(ctx, tx, s, actorID, formID, s.clock().UnixMilli()); err != nil {
		return err
	}
	return tx.Commit()
}

// revokeFormLinkTx revokes the form's active link, if any, and records it;
// ErrNotFound when there is none.
func revokeFormLinkTx(ctx context.Context, tx *sql.Tx, s *Service, actorID, formID string, now int64) error {
	var id, projectID string
	err := tx.QueryRowContext(ctx, `SELECT id, project_id FROM form_links WHERE form_id = ? AND revoked_at IS NULL`, formID).Scan(&id, &projectID)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE form_links SET revoked_at = ? WHERE id = ?`, now, id); err != nil {
		return err
	}
	return s.audit.RecordTx(ctx, tx, audit.FormLinkRevoked(actorID, id, formID, projectID))
}

// LookupFormLink resolves a secret to its active link; every failure is
// ErrFormLinkInvalid.
func (s *Service) LookupFormLink(ctx context.Context, secret string) (*ResolvedFormLink, error) {
	secret = strings.TrimSpace(secret)
	if len(secret) != formLinkSecretLen || !strings.HasPrefix(secret, FormLinkSecretPrefix) {
		return nil, ErrFormLinkInvalid
	}
	want := hashToken(secret)
	l, stored, err := s.formLink(ctx, "f.token_hash = ?", want)
	if err != nil {
		return nil, err
	}
	if subtle.ConstantTimeCompare([]byte(stored), []byte(want)) != 1 {
		return nil, ErrFormLinkInvalid
	}
	return l, nil
}

// FormLinkByID is the active link id, for a confirmation, which names its
// link by id (desk-forms D5); every failure is ErrFormLinkInvalid.
func (s *Service) FormLinkByID(ctx context.Context, id string) (*ResolvedFormLink, error) {
	l, _, err := s.formLink(ctx, "f.id = ?", id)
	return l, err
}

// formLink reads the active link that where (a condition on form_links f)
// selects, and its stored hash.
func (s *Service) formLink(ctx context.Context, where string, arg any) (*ResolvedFormLink, string, error) {
	var l ResolvedFormLink
	var stored string
	var deactivated sql.NullInt64
	err := s.db.QueryRowContext(ctx, `SELECT f.id, f.token_hash, f.form_id, f.project_id, f.created_by, f.created_at, f.last_used_at, st.deactivated_at
		FROM form_links f LEFT JOIN user_status st ON st.user_id = f.created_by
		WHERE `+where+` AND f.revoked_at IS NULL`, arg).
		Scan(&l.ID, &stored, &l.FormID, &l.ProjectID, &l.CreatedBy, &l.CreatedAt, &l.LastUsedAt, &deactivated)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, "", ErrFormLinkInvalid
	}
	if err != nil {
		return nil, "", err
	}
	l.CreatorDeactivated = deactivated.Valid
	return &l, stored, nil
}

// TouchFormLink stamps last_used_at, at most once a minute.
func (s *Service) TouchFormLink(ctx context.Context, id string) error {
	now := s.clock().UnixMilli()
	_, err := s.db.ExecContext(ctx, `UPDATE form_links SET last_used_at = ? WHERE id = ? AND (last_used_at IS NULL OR last_used_at < ?)`, now, id, now-60_000)
	return err
}
