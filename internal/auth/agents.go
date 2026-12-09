package auth

import (
	"context"
	"database/sql"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// Agent accounts (OpenSpec change `agent-accounts`, design D1-D3):
// non-interactive accounts stored in `users` with a row in `agent_accounts`.
// Each agent account has one human owner who creates, renames, disables,
// reactivates and deletes it, and mints `agent`-scoped tokens for it.

const (
	// AccountKindAgent marks an agent account in API responses.
	AccountKindAgent = "agent"
	// MaxAgentNameLen is the maximum display name length in runes.
	MaxAgentNameLen = 60
)

// ErrInvalidAgentName is returned when an agent name is empty or too long.
var ErrInvalidAgentName = errors.New("agent name must be 1 to 60 characters")

// ErrAgentAccount is returned when an interactive auth operation targets an
// agent account.
var ErrAgentAccount = errors.New("agent accounts cannot sign in interactively")

// AgentAccount is the public view of a human-owned agent account.
type AgentAccount struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Kind       string `json:"kind"`
	OwnerID    string `json:"ownerId"`
	CreatedAt  int64  `json:"createdAt"`
	DisabledAt *int64 `json:"disabledAt,omitempty"`
}

func cleanAgentName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if n := utf8.RuneCountInString(name); n < 1 || n > MaxAgentNameLen {
		return "", ErrInvalidAgentName
	}
	return name, nil
}

func agentEmail(id string) string {
	return "agent+" + id + "@agent.local"
}

// IsAgentAccount reports whether userID is an agent account.
func (s *Service) IsAgentAccount(ctx context.Context, userID string) (bool, error) {
	return isAgentAccountQ(ctx, s.db, userID)
}

func isAgentAccountQ(ctx context.Context, q rowQuerier, userID string) (bool, error) {
	var one int
	err := q.QueryRowContext(ctx, `SELECT 1 FROM agent_accounts WHERE user_id = ?`, userID).Scan(&one)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	return err == nil, err
}

// AgentOwnerID returns the human owner's user id for an agent account, or
// ErrNotFound when userID is not an agent account.
func (s *Service) AgentOwnerID(ctx context.Context, userID string) (string, error) {
	var ownerID string
	err := s.db.QueryRowContext(ctx, `SELECT owner_id FROM agent_accounts WHERE user_id = ?`, userID).Scan(&ownerID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return ownerID, err
}

// CreateAgent creates a new agent account owned by ownerID.
func (s *Service) CreateAgent(ctx context.Context, ownerID, name string) (*AgentAccount, error) {
	clean, err := cleanAgentName(name)
	if err != nil {
		return nil, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()

	if isAgent, err := isAgentAccountQ(ctx, tx, ownerID); err != nil {
		return nil, err
	} else if isAgent {
		return nil, ErrAgentAccount
	}
	if err := s.checkMemberLimit(ctx, tx); err != nil {
		return nil, err
	}
	now := s.clock().UnixMilli()
	id := ids.New()
	if _, err := tx.ExecContext(ctx, `INSERT INTO users(id,email,name,password_hash,role,created_at) VALUES(?,?,?,'','member',?)`,
		id, agentEmail(id), clean, now); err != nil {
		return nil, err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO agent_accounts(user_id,owner_id,created_at) VALUES(?,?,?)`,
		id, ownerID, now); err != nil {
		return nil, err
	}
	if err := s.audit.RecordTx(ctx, tx, audit.AgentCreated(ownerID, id)); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return &AgentAccount{ID: id, Name: clean, Kind: AccountKindAgent, OwnerID: ownerID, CreatedAt: now}, nil
}

// ListAgents returns every agent account owned by ownerID, ordered by creation time.
func (s *Service) ListAgents(ctx context.Context, ownerID string) ([]AgentAccount, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT u.id, u.name, a.owner_id, a.created_at, st.deactivated_at
		FROM agent_accounts a
		JOIN users u ON u.id = a.user_id
		LEFT JOIN user_status st ON st.user_id = u.id
		WHERE a.owner_id = ?
		ORDER BY a.created_at ASC, u.id ASC`, ownerID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []AgentAccount{}
	for rows.Next() {
		var a AgentAccount
		var disabled sql.NullInt64
		if err := rows.Scan(&a.ID, &a.Name, &a.OwnerID, &a.CreatedAt, &disabled); err != nil {
			return nil, err
		}
		a.Kind = AccountKindAgent
		if disabled.Valid {
			v := disabled.Int64
			a.DisabledAt = &v
		}
		out = append(out, a)
	}
	return out, rows.Err()
}

func loadOwnedAgentTx(ctx context.Context, tx *sql.Tx, ownerID, agentID string) (*AgentAccount, error) {
	var a AgentAccount
	var disabled sql.NullInt64
	err := tx.QueryRowContext(ctx, `SELECT u.id, u.name, a.owner_id, a.created_at, st.deactivated_at
		FROM agent_accounts a
		JOIN users u ON u.id = a.user_id
		LEFT JOIN user_status st ON st.user_id = u.id
		WHERE a.user_id = ? AND a.owner_id = ?`, agentID, ownerID).
		Scan(&a.ID, &a.Name, &a.OwnerID, &a.CreatedAt, &disabled)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	a.Kind = AccountKindAgent
	if disabled.Valid {
		v := disabled.Int64
		a.DisabledAt = &v
	}
	return &a, nil
}

// RenameAgent changes an owned agent account's display name.
func (s *Service) RenameAgent(ctx context.Context, ownerID, agentID, name string) (*AgentAccount, error) {
	clean, err := cleanAgentName(name)
	if err != nil {
		return nil, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	a, err := loadOwnedAgentTx(ctx, tx, ownerID, agentID)
	if err != nil {
		return nil, err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE users SET name = ? WHERE id = ?`, clean, agentID); err != nil {
		return nil, err
	}
	if err := s.audit.RecordTx(ctx, tx, audit.AgentRenamed(ownerID, agentID)); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	a.Name = clean
	return a, nil
}

// DisableAgent marks an owned agent account deactivated, immediately refusing
// all of its API tokens and excluding it from the hosted member limit.
func (s *Service) DisableAgent(ctx context.Context, ownerID, agentID string) (*AgentAccount, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	a, err := loadOwnedAgentTx(ctx, tx, ownerID, agentID)
	if err != nil {
		return nil, err
	}
	now := s.clock().UnixMilli()
	if a.DisabledAt == nil {
		if _, err := tx.ExecContext(ctx, `INSERT INTO user_status(user_id, deactivated_at) VALUES(?, ?)
			ON CONFLICT(user_id) DO UPDATE SET deactivated_at = excluded.deactivated_at`, agentID, now); err != nil {
			return nil, err
		}
		if err := s.audit.RecordTx(ctx, tx, audit.AgentDisabled(ownerID, agentID)); err != nil {
			return nil, err
		}
		a.DisabledAt = &now
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return a, nil
}

// ReactivateAgent re-enables a disabled owned agent account, checking the
// hosted member limit first.
func (s *Service) ReactivateAgent(ctx context.Context, ownerID, agentID string) (*AgentAccount, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	a, err := loadOwnedAgentTx(ctx, tx, ownerID, agentID)
	if err != nil {
		return nil, err
	}
	if a.DisabledAt != nil {
		if err := s.checkMemberLimit(ctx, tx); err != nil {
			return nil, err
		}
		if _, err := tx.ExecContext(ctx, `UPDATE user_status SET deactivated_at = NULL WHERE user_id = ?`, agentID); err != nil {
			return nil, err
		}
		if err := s.audit.RecordTx(ctx, tx, audit.AgentReactivated(ownerID, agentID)); err != nil {
			return nil, err
		}
		a.DisabledAt = nil
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return a, nil
}

// DeleteAgent permanently removes an owned agent account, running beforeDelete
// so assigned tasks are unassigned and memberships cleaned up in the same tx.
func (s *Service) DeleteAgent(ctx context.Context, ownerID, agentID string) ([]string, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	if _, err := loadOwnedAgentTx(ctx, tx, ownerID, agentID); err != nil {
		return nil, err
	}
	var notify []string
	if s.beforeDelete != nil {
		if notify, err = s.beforeDelete(ctx, tx, agentID); err != nil {
			return nil, err
		}
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM users WHERE id = ?`, agentID); err != nil {
		return nil, err
	}
	if err := s.audit.RecordTx(ctx, tx, audit.AgentDeleted(ownerID, agentID)); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return notify, nil
}

// CreateAgentToken mints an `agent`-scoped API token bound to an owned agent account.
func (s *Service) CreateAgentToken(ctx context.Context, ownerID, agentID, name string, workspaces []string) (*Token, string, error) {
	if _, err := s.verifyOwnedAgent(ctx, ownerID, agentID); err != nil {
		return nil, "", err
	}
	return s.createTokenWith(ctx, agentID, name, ScopeAgent, time.Time{}, workspaces)
}

// ListAgentTokens lists API tokens belonging to an owned agent account.
func (s *Service) ListAgentTokens(ctx context.Context, ownerID, agentID string) ([]Token, error) {
	if _, err := s.verifyOwnedAgent(ctx, ownerID, agentID); err != nil {
		return nil, err
	}
	return s.ListTokens(ctx, agentID)
}

// RevokeAgentToken deletes an API token belonging to an owned agent account.
func (s *Service) RevokeAgentToken(ctx context.Context, ownerID, agentID, tokenID string) error {
	if _, err := s.verifyOwnedAgent(ctx, ownerID, agentID); err != nil {
		return err
	}
	return s.DeleteToken(ctx, agentID, tokenID)
}

func (s *Service) verifyOwnedAgent(ctx context.Context, ownerID, agentID string) (*AgentAccount, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	return loadOwnedAgentTx(ctx, tx, ownerID, agentID)
}

// deleteOwnedAgentsTx removes every agent account owned by ownerID inside an
// outer DeleteUser transaction, running beforeDelete for each agent first.
func (s *Service) deleteOwnedAgentsTx(ctx context.Context, tx *sql.Tx, ownerID string) ([]string, error) {
	rows, err := tx.QueryContext(ctx, `SELECT user_id FROM agent_accounts WHERE owner_id = ?`, ownerID)
	if err != nil {
		return nil, err
	}
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return nil, err
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	var notify []string
	for _, id := range ids {
		if s.beforeDelete != nil {
			more, err := s.beforeDelete(ctx, tx, id)
			if err != nil {
				return nil, err
			}
			notify = append(notify, more...)
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM users WHERE id = ?`, id); err != nil {
			return nil, err
		}
	}
	return notify, nil
}

// OwnedAgent returns an agent account the owner owns, ErrNotFound otherwise
// (an account of another owner reads as missing).
func (s *Service) OwnedAgent(ctx context.Context, ownerID, agentID string) (*AgentAccount, error) {
	return s.verifyOwnedAgent(ctx, ownerID, agentID)
}
