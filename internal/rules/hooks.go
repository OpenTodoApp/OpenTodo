package rules

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"errors"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/ruleval"
)

// Routine addresses (OpenSpec change routine-webhook-trigger): a routine whose
// trigger is `webhook` runs when its secret address is called. The address is
// server state (design D2): one per routine, only the secret's hash is kept.

// HookPrefix marks the secret of a routine's address.
const HookPrefix = "oth_"

// SourceWebhook is the source of a run its address started (design D3).
const SourceWebhook = "webhook"

var (
	// ErrHookInvalid covers every address that leads nowhere: unknown,
	// malformed, its routine deleted or no longer triggered by a webhook.
	ErrHookInvalid = errors.New("no such address")
	// ErrRoutineOff: the routine of the address is turned off.
	ErrRoutineOff = errors.New("this routine is off")
	// ErrHookLimited: the address was called too often.
	ErrHookLimited = errors.New("this address was called too often; try again later")
	// ErrNotWebhook: only a routine triggered by a webhook has an address.
	ErrNotWebhook = errors.New("only a routine triggered by its address can have one")
)

// Address is what the app shows of an address: never its secret.
type Address struct {
	CreatedAt  int64  `json:"created_at"`
	LastUsedAt *int64 `json:"last_used_at"`
}

func hookHash(secret string) string {
	sum := sha256.Sum256([]byte(secret))
	return hex.EncodeToString(sum[:])
}

// Hook reads a routine's address; nil when it has none.
func (s *Store) Hook(ctx context.Context, ruleID string) (*Address, error) {
	var h Address
	var used sql.NullInt64
	err := s.db.QueryRowContext(ctx, `SELECT created_at, last_used_at FROM routine_hooks WHERE rule_id = ?`, ruleID).Scan(&h.CreatedAt, &used)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	if used.Valid {
		h.LastUsedAt = &used.Int64
	}
	return &h, nil
}

// MakeHook makes a routine's address for a user, replacing the one it had,
// and returns its secret; the old secret stops working at once.
func (s *Store) MakeHook(ctx context.Context, ruleID, userID string) (string, *Address, error) {
	secret := HookPrefix + ids.Secret(32)
	now := s.now().UnixMilli()
	if _, err := s.db.ExecContext(ctx, `INSERT OR REPLACE INTO routine_hooks (rule_id, user_id, hash, created_at, last_used_at) VALUES (?, ?, ?, ?, NULL)`,
		ruleID, userID, hookHash(secret), now); err != nil {
		return "", nil, err
	}
	return secret, &Address{CreatedAt: now}, nil
}

// RemoveHook deletes a routine's address; false when it had none.
func (s *Store) RemoveHook(ctx context.Context, ruleID string) (bool, error) {
	res, err := s.db.ExecContext(ctx, `DELETE FROM routine_hooks WHERE rule_id = ?`, ruleID)
	if err != nil {
		return false, err
	}
	n, _ := res.RowsAffected()
	return n > 0, nil
}

// hookOf resolves a secret to its routine and the person who made the address.
func (s *Store) hookOf(ctx context.Context, secret string) (ruleID, userID string, err error) {
	if !strings.HasPrefix(secret, HookPrefix) || len(secret) > 128 {
		return "", "", ErrHookInvalid
	}
	h := hookHash(secret)
	var stored string
	// A deactivated account's addresses lead nowhere, as its sessions do.
	err = s.db.QueryRowContext(ctx, `SELECT rule_id, user_id, hash FROM routine_hooks WHERE hash = ?
		AND user_id NOT IN (SELECT user_id FROM user_status WHERE deactivated_at IS NOT NULL)`, h).Scan(&ruleID, &userID, &stored)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && subtle.ConstantTimeCompare([]byte(stored), []byte(h)) != 1) {
		return "", "", ErrHookInvalid
	}
	return ruleID, userID, err
}

// RunHook runs the routine of an address (design D3): as the person who made
// it, with the source webhook, under every check of a manual run. key is the
// caller's idempotency key; empty runs every time. allow is asked, with the
// routine's id, only for an address that exists, so wrong guesses never fill
// the caller's limiter.
func (e *Engine) RunHook(ctx context.Context, secret, key string, allow func(ruleID string) bool) (Result, error) {
	ruleID, uid, err := e.Store.hookOf(ctx, secret)
	if err != nil {
		return Result{}, err
	}
	if !allow(ruleID) {
		return Result{}, ErrHookLimited
	}
	r, err := e.findRule(ctx, uid, ruleID)
	if err != nil && !errors.Is(err, ErrNotFound) {
		return Result{}, err
	}
	if err != nil || r.Trigger.Kind != ruleval.Webhook {
		// The routine is gone or no longer started by its address: so is the
		// address, even if the trigger comes back later (design D2).
		_, _ = e.Store.RemoveHook(ctx, ruleID)
		return Result{}, ErrHookInvalid
	}
	if !r.Enabled {
		return Result{}, ErrRoutineOff
	}
	if _, err := e.Store.db.ExecContext(ctx, `UPDATE routine_hooks SET last_used_at = ? WHERE rule_id = ?`, e.now().UnixMilli(), ruleID); err != nil {
		return Result{}, err
	}
	runID := "hook:" + ids.New()
	if key != "" {
		runID = "hook:" + key
	}
	res, err := e.RunNow(ctx, uid, RunRequest{RuleID: ruleID, RunID: runID, Source: SourceWebhook})
	if errors.Is(err, ErrNotFound) {
		// The maker lost the routine (a shared project they left).
		return Result{}, ErrHookInvalid
	}
	return res, err
}

// HookRule checks that uid may manage the address of a routine and returns
// whether its trigger is a webhook.
func (e *Engine) HookRule(ctx context.Context, uid, ruleID string) (bool, error) {
	r, err := e.findRule(ctx, uid, ruleID)
	if err != nil {
		return false, err
	}
	if err := e.memberMayRun(ctx, uid, r); err != nil {
		return false, err
	}
	return r.Trigger.Kind == ruleval.Webhook, nil
}
