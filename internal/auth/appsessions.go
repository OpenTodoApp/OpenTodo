package auth

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// Signed-in apps (OpenSpec change app-sign-in). The
// OpenTodo app's grants live in app_sign_in_grant (internal/mcpoauth); their
// access tokens are API tokens of the `app` scope. Ending every session of an
// account ends them too.

// CreateAppToken mints an access token of the app for userID that stops
// working at expiresAt.
func (s *Service) CreateAppToken(ctx context.Context, userID, name string, expiresAt time.Time) (*Token, string, error) {
	if expiresAt.IsZero() {
		return nil, "", fmt.Errorf("auth: an app token needs an expiry")
	}
	return s.createToken(ctx, userID, name, ScopeApp, expiresAt)
}

// bumpDeviceEndedSQL adds one to the account's ending counter (device-sign-in
// D5). Every transaction that ends an account's sessions runs it, so a device
// approval that no device has collected yet, which lives in memory, is refused
// when its grant would be created.
const bumpDeviceEndedSQL = `INSERT INTO device_sign_in_ended(user_id, n) VALUES(?, 1)
	ON CONFLICT(user_id) DO UPDATE SET n = n + 1`

// ErrSessionGone: the session asked about is no longer valid.
var ErrSessionGone = errors.New("auth: the session has ended")

// DeviceEndedCount reads the account's ending counter in the statement that
// checks the session is still there, so an approval cannot slip in behind an
// ending that removed the session (device-sign-in D5). ErrSessionGone when the
// session or the account is gone.
func (s *Service) DeviceEndedCount(ctx context.Context, userID, sessionHash string) (int64, error) {
	var n int64
	err := s.db.QueryRowContext(ctx, `SELECT COALESCE((SELECT n FROM device_sign_in_ended WHERE user_id = s.user_id), 0)
		FROM sessions s WHERE s.token_hash = ? AND s.user_id = ? AND s.expires_at > ?
		AND s.user_id NOT IN (SELECT user_id FROM user_status WHERE deactivated_at IS NOT NULL)`,
		sessionHash, userID, s.clock().UnixMilli()).Scan(&n)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, ErrSessionGone
	}
	return n, err
}

// endAppSessionsTx revokes every signed-in app and device of userID in tx: the
// grants, so no refresh token works, and their access tokens, so the next
// request is refused. A device's access token has no marker like the app's
// (device-sign-in D5): the grant names it.
func endAppSessionsTx(ctx context.Context, tx *sql.Tx, userID string) error {
	for _, q := range []string{
		bumpDeviceEndedSQL,
		"DELETE FROM api_tokens WHERE user_id = ? AND id IN (SELECT token_id FROM api_token_app)",
		"DELETE FROM app_sign_in_grant WHERE user_id = ?",
		"DELETE FROM api_tokens WHERE user_id = ? AND id IN (SELECT token_id FROM device_sign_in_grant)",
		"DELETE FROM device_sign_in_grant WHERE user_id = ?",
	} {
		if _, err := tx.ExecContext(ctx, q, userID); err != nil {
			return fmt.Errorf("end app sessions: %w", err)
		}
	}
	return nil
}
