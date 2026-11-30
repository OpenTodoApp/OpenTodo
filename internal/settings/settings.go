// Package settings stores owner-level server settings and the secrets that go
// with them.
//
// Non-secret settings live in the shared `settings` key/value table as JSON
// values. Only the owner may change them; callers enforce that at the HTTP layer
// (see httpapi.requireOwner) because this package has no notion of users.
//
// Secrets (destination credentials, encryption passphrases) never touch the
// database: they live in small JSON files under <data>/secrets/ with mode 0600,
// so a database snapshot never contains the keys to itself.
package settings

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// Store reads and writes JSON values in the settings table.
type Store struct {
	db  *sql.DB
	now func() time.Time
}

// New wires a Store.
func New(db *sql.DB) *Store { return &Store{db: db, now: time.Now} }

// Get loads key into dst. It reports false (and leaves dst untouched) when the
// key does not exist or holds NULL (the value column is nullable on installs
// where the webhooks migration created the table).
func (s *Store) Get(ctx context.Context, key string, dst any) (bool, error) {
	var raw sql.NullString
	err := s.db.QueryRowContext(ctx, `SELECT value FROM settings WHERE key = ?`, key).Scan(&raw)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && !raw.Valid) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("read setting %s: %w", key, err)
	}
	if err := json.Unmarshal([]byte(raw.String), dst); err != nil {
		return false, fmt.Errorf("decode setting %s: %w", key, err)
	}
	return true, nil
}

// Set stores v as the JSON value of key.
func (s *Store) Set(ctx context.Context, key string, v any) error {
	raw, err := json.Marshal(v)
	if err != nil {
		return fmt.Errorf("encode setting %s: %w", key, err)
	}
	if err := WriteString(ctx, s.db, key, string(raw), s.now()); err != nil {
		return fmt.Errorf("write setting %s: %w", key, err)
	}
	return nil
}

// GetString returns a plain (non-JSON) string value, or "" when absent or NULL.
func (s *Store) GetString(ctx context.Context, key string) (string, error) {
	return ReadString(ctx, s.db, key)
}

// ReadString is GetString on q, a *sql.DB or the caller's *sql.Tx: key's plain
// string value, "" when absent or NULL. It reads the table every time.
func ReadString(ctx context.Context, q rowQuerier, key string) (string, error) {
	var v sql.NullString // the value column is nullable on some installs
	err := q.QueryRowContext(ctx, `SELECT value FROM settings WHERE key = ?`, key).Scan(&v)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return v.String, err
}

type execer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// WriteString stores value as key's plain string value on q, a *sql.DB or the
// caller's *sql.Tx, updated at now. It records nothing: a caller that audits
// the change does so on the same transaction.
func WriteString(ctx context.Context, q execer, key, value string, now time.Time) error {
	_, err := q.ExecContext(ctx, `INSERT INTO settings(key, value, updated_at) VALUES(?, ?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
		key, value, now.UnixMilli())
	return err
}

// Delete removes key (no error when absent).
func (s *Store) Delete(ctx context.Context, key string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM settings WHERE key = ?`, key)
	return err
}

// EnsureSecret reads the random secret stored under key, creating it once from
// n random bytes. The insert never overwrites, so concurrent first starts agree
// on one value.
func EnsureSecret(ctx context.Context, db *sql.DB, key string, n int, now time.Time) (string, error) {
	fresh, _ := json.Marshal(ids.Secret(n))
	if _, err := db.ExecContext(ctx, `INSERT INTO settings(key, value, updated_at) VALUES(?, ?, ?) ON CONFLICT(key) DO NOTHING`,
		key, string(fresh), now.UnixMilli()); err != nil {
		return "", fmt.Errorf("store %s: %w", key, err)
	}
	var raw, secret string
	if err := db.QueryRowContext(ctx, `SELECT value FROM settings WHERE key = ?`, key).Scan(&raw); err != nil {
		return "", fmt.Errorf("read %s: %w", key, err)
	}
	if json.Unmarshal([]byte(raw), &secret) != nil || secret == "" {
		return "", fmt.Errorf("read %s: malformed value", key)
	}
	return secret, nil
}

// GenerationKey holds the op-log generation (see docs/sync.md).
const GenerationKey = "generation"
