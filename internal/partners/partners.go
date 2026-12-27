// Package partners stores habit partners (OpenSpec change habit-partners): who
// may see one of a person's habits, and the cheers between the two. It is
// server-side account state like project membership, never ops; what a partner
// sees of a habit is computed by internal/agenttools (SharedHabits).
package partners

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Modes of a partnership.
const (
	Watch    = "watch"    // the owner does the habit, the partner sees it
	Together = "together" // each does a habit of their own
)

// Kinds of cheer.
const (
	Cheer  = "cheer"
	Wave   = "wave"
	Sealed = "sealed"
)

// Limits (design D8).
const (
	TTL             = 14 * 24 * time.Hour
	MaxPerHabit     = 5
	MaxPerAccount   = 50
	MaxText         = 140
	MaxSealedAfter  = 100
	maxCheersPerDay = 30
	maxSealed       = 5
	// recentCheers is how many cheers of a partnership a list carries, besides
	// the sealed notes still waiting.
	recentCheers = 20
)

// Errors callers turn into their own codes.
var (
	ErrNotFound = errors.New("no such partnership")
	ErrLimit    = errors.New("the limit is reached")
	ErrWaved    = errors.New("already waved today")
	ErrTooMany  = errors.New("too many cheers today")
	ErrAlready  = errors.New("already a partner of this habit")
)

// Partnership is one invitation or accepted partnership.
type Partnership struct {
	ID, OwnerID, TaskID, PartnerID, PartnerTaskID, Email, Mode, Since string

	CreatedAt, ExpiresAt, AcceptedAt int64
	Declined                         bool
}

// Active reports an accepted partnership.
func (p Partnership) Active() bool { return p.AcceptedAt != 0 }

// Other is the person on the other side of userID.
func (p Partnership) Other(userID string) string {
	if userID == p.OwnerID {
		return p.PartnerID
	}
	return p.OwnerID
}

// HabitOf is the habit userID does in the partnership, "" for one who watches.
func (p Partnership) HabitOf(userID string) string {
	if userID == p.OwnerID {
		return p.TaskID
	}
	return p.PartnerTaskID
}

// Message is one cheer, wave or sealed note.
type Message struct {
	ID, PartnershipID, FromID, Kind, Text, Day string

	OpensAt             int // the receiver's kept days that open a sealed note
	Opened, Thanked     bool
	CreatedAt, OpenedAt int64
}

// Service reads and writes the two tables.
type Service struct {
	db  *sql.DB
	now func() time.Time
}

// New returns a Service on the server database.
func New(db *sql.DB, now func() time.Time) *Service { return &Service{db: db, now: now} }

const columns = `id, owner_id, task_id, COALESCE(partner_id,''), partner_task_id, email, mode, since, created_at, expires_at, COALESCE(accepted_at,0), declined_at IS NOT NULL`

func scan(row store.Scanner) (Partnership, error) {
	var p Partnership
	err := row.Scan(&p.ID, &p.OwnerID, &p.TaskID, &p.PartnerID, &p.PartnerTaskID, &p.Email, &p.Mode, &p.Since, &p.CreatedAt, &p.ExpiresAt, &p.AcceptedAt, &p.Declined)
	return p, err
}

// live is the condition of a row that still means something.
const live = `(accepted_at IS NOT NULL OR expires_at > ?)`

// Invite stores an invitation. partnerID is empty for an address without an
// account. created is false when nothing new is to be announced: the same
// invitation is already open, or the person declined it and it has not expired;
// the caller answers the same either way (design D4).
func (s *Service) Invite(ctx context.Context, ownerID, taskID, partnerID, email, mode string) (p Partnership, created bool, err error) {
	email = strings.ToLower(strings.TrimSpace(email))
	now := s.now()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return p, false, err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `DELETE FROM habit_partners WHERE owner_id = ? AND accepted_at IS NULL AND expires_at <= ?`, ownerID, now.UnixMilli()); err != nil {
		return p, false, err
	}
	old, err := scan(tx.QueryRowContext(ctx, `SELECT `+columns+` FROM habit_partners WHERE owner_id = ? AND task_id = ? AND email = ?`, ownerID, taskID, email))
	switch {
	case err == nil && old.Active():
		return old, false, ErrAlready
	case err == nil:
		// The address may name an account by now; a declined invitation stays declined.
		if old.Declined || (old.PartnerID == partnerID && old.Mode == mode) {
			return old, false, tx.Commit()
		}
		if _, err := tx.ExecContext(ctx, `UPDATE habit_partners SET partner_id = NULLIF(?, ''), mode = ? WHERE id = ?`, partnerID, mode, old.ID); err != nil {
			return p, false, err
		}
		announce := old.PartnerID != partnerID
		old.PartnerID, old.Mode = partnerID, mode
		return old, announce, tx.Commit()
	case !errors.Is(err, sql.ErrNoRows):
		return p, false, err
	}
	var habit, account int
	if err := tx.QueryRowContext(ctx, `SELECT COALESCE(SUM(task_id = ?),0), COUNT(*) FROM habit_partners WHERE owner_id = ?`, taskID, ownerID).Scan(&habit, &account); err != nil {
		return p, false, err
	}
	if habit >= MaxPerHabit || account >= MaxPerAccount {
		return p, false, ErrLimit
	}
	p = Partnership{ID: ids.New(), OwnerID: ownerID, TaskID: taskID, PartnerID: partnerID, Email: email, Mode: mode, CreatedAt: now.UnixMilli(), ExpiresAt: now.Add(TTL).UnixMilli()}
	if _, err := tx.ExecContext(ctx, `INSERT INTO habit_partners(id,owner_id,task_id,partner_id,email,mode,created_at,expires_at) VALUES(?,?,?,NULLIF(?,''),?,?,?,?)`,
		p.ID, ownerID, taskID, partnerID, email, mode, p.CreatedAt, p.ExpiresAt); err != nil {
		return p, false, err
	}
	return p, true, tx.Commit()
}

// List is what userID takes part in, oldest first: their own invitations, open
// or accepted, and the ones addressed to them that they did not decline.
func (s *Service) List(ctx context.Context, userID string) ([]Partnership, error) {
	return store.AppendRows(ctx, s.db, []Partnership{}, scan, `SELECT `+columns+` FROM habit_partners
		WHERE (owner_id = ? OR (partner_id = ? AND declined_at IS NULL)) AND `+live+` ORDER BY created_at, id`, userID, userID, s.now().UnixMilli())
}

// Get is one partnership userID takes part in, or ErrNotFound.
func (s *Service) Get(ctx context.Context, userID, id string) (Partnership, error) {
	p, err := scan(s.db.QueryRowContext(ctx, `SELECT `+columns+` FROM habit_partners
		WHERE id = ? AND (owner_id = ? OR (partner_id = ? AND declined_at IS NULL)) AND `+live, id, userID, userID, s.now().UnixMilli()))
	if errors.Is(err, sql.ErrNoRows) {
		return p, ErrNotFound
	}
	return p, err
}

// Accept turns the invitation of partnerID into a partnership. habitID is the
// partner's own habit ("" for watch), since their date today.
func (s *Service) Accept(ctx context.Context, partnerID, id, habitID, since string) error {
	now := s.now().UnixMilli()
	res, err := s.db.ExecContext(ctx, `UPDATE habit_partners SET accepted_at = ?, partner_task_id = ?, since = ?
		WHERE id = ? AND partner_id = ? AND accepted_at IS NULL AND declined_at IS NULL AND expires_at > ?`, now, habitID, since, id, partnerID, now)
	return affected(res, err)
}

// End removes what p is to userID: an invitation they got is declined, which
// the inviter is not told; anything else is deleted with its cheers.
func (s *Service) End(ctx context.Context, userID string, p Partnership) error {
	if !p.Active() && userID != p.OwnerID {
		res, err := s.db.ExecContext(ctx, `UPDATE habit_partners SET declined_at = ? WHERE id = ? AND partner_id = ? AND accepted_at IS NULL`, s.now().UnixMilli(), p.ID, userID)
		return affected(res, err)
	}
	res, err := s.db.ExecContext(ctx, `DELETE FROM habit_partners WHERE id = ? AND (owner_id = ? OR partner_id = ?)`, p.ID, userID, userID)
	return affected(res, err)
}

func affected(res sql.Result, err error) error {
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil || n == 0 {
		return errors.Join(err, ErrNotFound)
	}
	return nil
}

// Send stores a message from fromID on the receiver's day. opensAt is a sealed
// note's kept days. The caller has checked that both take part.
func (s *Service) Send(ctx context.Context, partnershipID, fromID, kind, text, day string, opensAt int) (Message, error) {
	now := s.now().UnixMilli()
	m := Message{ID: ids.New(), PartnershipID: partnershipID, FromID: fromID, Kind: kind, Text: text, Day: day, OpensAt: opensAt, CreatedAt: now}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return m, err
	}
	defer tx.Rollback()
	var today, sealed, waved int
	if err := tx.QueryRowContext(ctx, `SELECT COALESCE(SUM(created_at > ?),0), COALESCE(SUM(kind = 'sealed' AND opened_at IS NULL),0), COALESCE(SUM(kind = 'wave' AND day = ?),0)
		FROM habit_cheers WHERE partnership_id = ? AND from_id = ?`, now-(24*time.Hour).Milliseconds(), day, partnershipID, fromID).Scan(&today, &sealed, &waved); err != nil {
		return m, err
	}
	switch {
	case kind == Wave && waved > 0:
		return m, ErrWaved
	case kind == Sealed && sealed >= maxSealed:
		return m, ErrLimit
	case today >= maxCheersPerDay:
		return m, ErrTooMany
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO habit_cheers(id,partnership_id,from_id,kind,text,day,opens_at,created_at) VALUES(?,?,?,?,?,?,NULLIF(?,0),?)`,
		m.ID, partnershipID, fromID, kind, text, day, opensAt, now); err != nil {
		return m, err
	}
	return m, tx.Commit()
}

const messageColumns = `id, partnership_id, from_id, kind, text, day, COALESCE(opens_at,0), COALESCE(opened_at,0), thanked_at IS NOT NULL, created_at`

func scanMessage(row store.Scanner) (Message, error) {
	var m Message
	err := row.Scan(&m.ID, &m.PartnershipID, &m.FromID, &m.Kind, &m.Text, &m.Day, &m.OpensAt, &m.OpenedAt, &m.Thanked, &m.CreatedAt)
	m.Opened = m.Kind != Sealed || m.OpenedAt != 0
	return m, err
}

// Messages are a partnership's sealed notes still waiting and its latest other
// messages, newest first.
func (s *Service) Messages(ctx context.Context, partnershipID string) ([]Message, error) {
	return store.AppendRows(ctx, s.db, []Message{}, scanMessage, `SELECT `+messageColumns+` FROM habit_cheers WHERE partnership_id = ?1 AND (
			(kind = 'sealed' AND opened_at IS NULL)
			OR id IN (SELECT id FROM habit_cheers WHERE partnership_id = ?1 AND (kind <> 'sealed' OR opened_at IS NOT NULL) ORDER BY COALESCE(opened_at, created_at) DESC, id LIMIT ?2))
		ORDER BY COALESCE(opened_at, created_at) DESC, id`, partnershipID, recentCheers)
}

// Open opens a sealed note; one that is open stays as it is.
func (s *Service) Open(ctx context.Context, messageID string) (int64, error) {
	now := s.now().UnixMilli()
	_, err := s.db.ExecContext(ctx, `UPDATE habit_cheers SET opened_at = ? WHERE id = ? AND kind = 'sealed' AND opened_at IS NULL`, now, messageID)
	return now, err
}

// Thank records userID's thank you for a message they received and may read.
// first is false when they had already thanked for it.
func (s *Service) Thank(ctx context.Context, userID, partnershipID, messageID string) (first bool, err error) {
	var thanked bool
	err = s.db.QueryRowContext(ctx, `SELECT thanked_at IS NOT NULL FROM habit_cheers
		WHERE id = ? AND partnership_id = ? AND from_id <> ? AND (kind <> 'sealed' OR opened_at IS NOT NULL)`, messageID, partnershipID, userID).Scan(&thanked)
	if errors.Is(err, sql.ErrNoRows) {
		return false, ErrNotFound
	}
	if err != nil || thanked {
		return false, err
	}
	_, err = s.db.ExecContext(ctx, `UPDATE habit_cheers SET thanked_at = ? WHERE id = ? AND thanked_at IS NULL`, s.now().UnixMilli(), messageID)
	return err == nil, err
}
