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

// PendingFormLink is the id of the form link an unexpired, unclaimed
// confirmation belongs to: the confirmation link names no form, so the
// caller checks that link before claiming. Every failure is
// ErrFormPendingInvalid.
func (s *Service) PendingFormLink(ctx context.Context, secret string) (string, error) {
	secret = strings.TrimSpace(secret)
	if len(secret) != formPendingSecretLen || !strings.HasPrefix(secret, FormPendingSecretPrefix) {
		return "", ErrFormPendingInvalid
	}
	var linkID string
	err := s.db.QueryRowContext(ctx, `SELECT link_id FROM form_pending WHERE token_hash = ? AND claimed_at IS NULL AND expires_at > ?`,
		hashToken(secret), s.clock().UnixMilli()).Scan(&linkID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrFormPendingInvalid
	}
	return linkID, err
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
// It reports false when the row is gone (swept as expired meanwhile): its files
// are then the caller's to remove.
func (s *Service) ReleasePendingForm(ctx context.Context, id string) (bool, error) {
	res, err := s.db.ExecContext(ctx, `UPDATE form_pending SET claimed_at = NULL WHERE id = ?`, id)
	if err != nil {
		return true, err
	}
	n, err := res.RowsAffected()
	return n == 1 || err != nil, err
}

// DeletePendingForm removes a submission: confirmed, or not sent.
func (s *Service) DeletePendingForm(ctx context.Context, id string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM form_pending WHERE id = ?`, id)
	return err
}

// PendingFormBytes is the size of the files waiting in the unconfirmed
// submissions of formID and of all uid's forms. Each has its own small budget
// apart from uid's attachment quota, so strangers can't fill that quota.
func (s *Service) PendingFormBytes(ctx context.Context, formID, uid string) (form, owner int64, err error) {
	err = s.db.QueryRowContext(ctx, `SELECT COALESCE(SUM(CASE WHEN form_id = ? THEN bytes END),0), COALESCE(SUM(bytes),0)
		FROM form_pending WHERE created_by = ? AND expires_at > ?`, formID, uid, s.clock().UnixMilli()).Scan(&form, &owner)
	return form, owner, err
}

// TakeExpiredPendingForms removes up to limit expired submissions and returns
// the payloads of those nobody claimed, so the caller removes their files. A
// claimed one may have become a request that owns its files; when it did not,
// the attachment orphan sweep removes them later.
func (s *Service) TakeExpiredPendingForms(ctx context.Context, limit int) ([][]byte, error) {
	return s.pendingPayloads(ctx, `DELETE FROM form_pending WHERE id IN
		(SELECT id FROM form_pending WHERE expires_at <= ? ORDER BY expires_at LIMIT ?) RETURNING payload, claimed_at IS NULL`, s.clock().UnixMilli(), limit)
}

// UnclaimedPendingForms returns the payloads of uid's unclaimed submissions,
// whose rows go with the account, so their files can go too.
func (s *Service) UnclaimedPendingForms(ctx context.Context, uid string) ([][]byte, error) {
	return s.pendingPayloads(ctx, `SELECT payload, 1 FROM form_pending WHERE created_by = ? AND claimed_at IS NULL`, uid)
}

// pendingPayloads runs a query of (payload, unclaimed) rows and returns the
// unclaimed payloads.
func (s *Service) pendingPayloads(ctx context.Context, query string, args ...any) ([][]byte, error) {
	rows, err := s.db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out [][]byte
	for rows.Next() {
		var p string
		var unclaimed bool
		if err := rows.Scan(&p, &unclaimed); err != nil {
			return nil, err
		}
		if unclaimed {
			out = append(out, []byte(p))
		}
	}
	return out, rows.Err()
}

// RequestMailTarget is what a request email needs about a task's request
// page: the page, the address its requester proved and their language.
type RequestMailTarget struct {
	PageID, Email, Lang string
}

// RequestPageMail returns the mail target of taskID's active request page, or
// ErrNotFound when there is none to mail: no page, revoked, an ordinary one,
// its publisher deactivated, or a request whose address was never proven
// (desk-forms D8).
func (s *Service) RequestPageMail(ctx context.Context, taskID string) (RequestMailTarget, error) {
	var t RequestMailTarget
	err := s.db.QueryRowContext(ctx, `SELECT p.id, m.email, m.lang FROM task_pages p
		JOIN request_page_mail m ON m.page_id = p.id
		LEFT JOIN user_status st ON st.user_id = p.user_id
		WHERE p.kind = 'task' AND p.task_id = ? AND st.deactivated_at IS NULL AND `+activeTaskPage, taskID, s.clock().UnixMilli()).
		Scan(&t.PageID, &t.Email, &t.Lang)
	if errors.Is(err, sql.ErrNoRows) {
		return t, ErrNotFound
	}
	return t, err
}

// MintRequestPageLink returns a new secret that opens the request page pageID,
// for one email. Only its hash is kept, until the page is revoked.
func (s *Service) MintRequestPageLink(ctx context.Context, pageID string) (string, error) {
	secret := ids.Secret(TaskPageSecretBytes)
	_, err := s.db.ExecContext(ctx, `INSERT INTO request_page_links(secret_hash, page_id, created_at) VALUES(?,?,?)`,
		hashToken(secret), pageID, s.clock().UnixMilli())
	return secret, err
}

// DropRequestPageLink forgets a minted secret whose email was not sent.
func (s *Service) DropRequestPageLink(ctx context.Context, secret string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM request_page_links WHERE secret_hash = ?`, hashToken(secret))
	return err
}
