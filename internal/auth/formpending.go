package auth

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// Pending form submissions (OpenSpec change `desk-forms`, design D5): a
// submission of a form with email confirmation waits in form_pending until its
// requester opens the link mailed to them, at most FormPendingTTL. Server-side
// data like form links: never ops, never synced, only a hash of the secret
// stored. The caller owns the payload; this file only keeps it.

// FormPendingSecretPrefix marks confirmation secrets.
const FormPendingSecretPrefix = "otq_"

// formPendingSecretLen is the prefix and 32 random bytes in unpadded base64url.
const formPendingSecretLen = len(FormPendingSecretPrefix) + 43

// FormPendingTTL is how long a submission waits for its confirmation.
const FormPendingTTL = 24 * time.Hour

// ErrFormPendingInvalid covers every unusable confirmation: unknown, expired,
// already used, being used, or of another link.
var ErrFormPendingInvalid = errors.New("this confirmation link has expired or was already used")

// PendingForm is a submission waiting for its confirmation.
type PendingForm struct {
	ID        string
	LinkID    string
	FormID    string
	CreatedBy string
	Payload   []byte
	Bytes     int64
}

// CreatePendingForm stores a submission and returns its id and the secret of
// its confirmation link, once.
func (s *Service) CreatePendingForm(ctx context.Context, p PendingForm) (id, secret string, err error) {
	now := s.clock()
	id, secret = ids.New(), FormPendingSecretPrefix+ids.Secret(32)
	_, err = s.db.ExecContext(ctx, `INSERT INTO form_pending(id,token_hash,link_id,form_id,created_by,payload,bytes,created_at,expires_at)
		VALUES(?,?,?,?,?,?,?,?,?)`, id, hashToken(secret), p.LinkID, p.FormID, p.CreatedBy, string(p.Payload), p.Bytes,
		now.UnixMilli(), now.Add(FormPendingTTL).UnixMilli())
	if err != nil {
		return "", "", err
	}
	return id, secret, nil
}

// ClaimPendingForm takes the submission of an unexpired, unclaimed
// confirmation of linkID for the caller alone: a link opened twice at once
// creates one request. The caller then finishes it (DeletePendingForm) or gives
// it back (ReleasePendingForm). Every failure is ErrFormPendingInvalid.
func (s *Service) ClaimPendingForm(ctx context.Context, linkID, secret string) (*PendingForm, error) {
	secret = strings.TrimSpace(secret)
	if len(secret) != formPendingSecretLen || !strings.HasPrefix(secret, FormPendingSecretPrefix) {
		return nil, ErrFormPendingInvalid
	}
	now := s.clock().UnixMilli()
	hash := hashToken(secret)
	res, err := s.db.ExecContext(ctx, `UPDATE form_pending SET claimed_at = ?
		WHERE token_hash = ? AND link_id = ? AND claimed_at IS NULL AND expires_at > ?`, now, hash, linkID, now)
	if err != nil {
		return nil, err
	}
	if n, err := res.RowsAffected(); err != nil || n != 1 {
		return nil, cmpErr(err, ErrFormPendingInvalid)
	}
	var p PendingForm
	var payload string
	err = s.db.QueryRowContext(ctx, `SELECT id, link_id, form_id, created_by, payload, bytes FROM form_pending WHERE token_hash = ?`, hash).
		Scan(&p.ID, &p.LinkID, &p.FormID, &p.CreatedBy, &payload, &p.Bytes)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrFormPendingInvalid
	}
	if err != nil {
		return nil, err
	}
	p.Payload = []byte(payload)
	return &p, nil
}

func cmpErr(err, fallback error) error {
	if err != nil {
		return err
	}
	return fallback
}

// ReleasePendingForm gives a claimed submission back, so its link works again.
func (s *Service) ReleasePendingForm(ctx context.Context, id string) error {
	_, err := s.db.ExecContext(ctx, `UPDATE form_pending SET claimed_at = NULL WHERE id = ?`, id)
	return err
}

// DeletePendingForm removes a submission: confirmed, or not sent.
func (s *Service) DeletePendingForm(ctx context.Context, id string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM form_pending WHERE id = ?`, id)
	return err
}

// PendingFormBytes is the size of the files waiting in uid's forms'
// unconfirmed submissions, which count against uid's attachment quota.
func (s *Service) PendingFormBytes(ctx context.Context, uid string) (int64, error) {
	var n int64
	err := s.db.QueryRowContext(ctx, `SELECT COALESCE(SUM(bytes),0) FROM form_pending WHERE created_by = ? AND expires_at > ?`,
		uid, s.clock().UnixMilli()).Scan(&n)
	return n, err
}

// TakeExpiredPendingForms removes up to limit expired submissions and returns
// their payloads, so the caller removes the files they hold.
func (s *Service) TakeExpiredPendingForms(ctx context.Context, limit int) ([][]byte, error) {
	now := s.clock().UnixMilli()
	rows, err := s.db.QueryContext(ctx, `DELETE FROM form_pending WHERE id IN
		(SELECT id FROM form_pending WHERE expires_at <= ? ORDER BY expires_at LIMIT ?) RETURNING payload`, now, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out [][]byte
	for rows.Next() {
		var p string
		if err := rows.Scan(&p); err != nil {
			return nil, err
		}
		out = append(out, []byte(p))
	}
	return out, rows.Err()
}

// RequestPageMail returns what a request email needs about taskID's page: the
// secret of its active request page and the requester's language, or
// ErrNotFound when the task has no such page (none, revoked, an ordinary one,
// or its publisher deactivated).
func (s *Service) RequestPageMail(ctx context.Context, taskID string) (secret, lang string, err error) {
	err = s.db.QueryRowContext(ctx, `SELECT m.secret, m.lang FROM task_pages p
		JOIN request_page_mail m ON m.page_id = p.id
		LEFT JOIN user_status st ON st.user_id = p.user_id
		WHERE p.kind = 'task' AND p.task_id = ? AND st.deactivated_at IS NULL AND `+activeTaskPage, taskID, s.clock().UnixMilli()).Scan(&secret, &lang)
	if errors.Is(err, sql.ErrNoRows) {
		return "", "", ErrNotFound
	}
	return secret, lang, err
}
