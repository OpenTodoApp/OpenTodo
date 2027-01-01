package mcpoauth

import (
	"context"
	"database/sql"
	"errors"
	"slices"
	"strings"
	"unicode"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Device sign-in (OpenSpec change device-sign-in): a device without a keyboard
// is signed in by a person on their phone. Its grants live in
// device_sign_in_grant, one per device, with a scope of read or full and
// optionally the workspaces the person limited it to. Their refresh tokens
// rotate on every use, with reuse detection, on the same code as the app's
// (rotate); an answer that got lost is replaced (replaceAnswer).

const (
	// DeviceScopeRead lets a device see tasks; DeviceScopeFull also change them.
	DeviceScopeRead = "read"
	DeviceScopeFull = "full"
	// MaxDeviceWorkspaces bounds the workspaces one device is limited to.
	MaxDeviceWorkspaces = 50
	// DeviceClientID names device sign-in in the audit log, where the app's
	// sign-in is AppClientID. It is no registered client.
	DeviceClientID = "opentodo-device"
)

// ValidDeviceScope reports whether scope is one a device may ask for.
func ValidDeviceScope(scope string) bool {
	return scope == DeviceScopeRead || scope == DeviceScopeFull
}

// CleanDeviceName is the name a device gave itself, as kept and shown. It
// comes from a caller nobody knows, so on top of CleanDevice it loses the
// Unicode categories Cc and Cf, which hold the direction overrides and most
// invisible characters a name could use to look like another one
// (device-sign-in D7), and the fillers and blanks that are in neither. An empty
// result is shown as an unnamed device.
func CleanDeviceName(name string) string {
	return CleanDevice(strings.Map(func(r rune) rune {
		if unicode.In(r, unicode.Cc, unicode.Cf, unicode.Other_Default_Ignorable_Code_Point) || r == '\u2800' {
			return -1
		}
		return r
	}, name))
}

// DeviceGrant is one signed-in device. Workspaces is nil for every workspace.
type DeviceGrant struct {
	ID               string
	UserID           string
	Device           string
	Scope            string
	TokenID          string
	Workspaces       []string
	RefreshExpiresAt int64
	CreatedAt        int64
	LastUsedAt       int64
}

var deviceTables = grantTables{grant: "device_sign_in_grant", used: "device_sign_in_refresh_used", revoked: "0", successor: true}

// CreateDeviceGrant starts a grant for one device and returns its first
// refresh token, or ErrNotFound for a deleted or deactivated account or one whose ending
// counter is no longer ended: an approval given before the person signed out
// everywhere, changed or reset the password or was deactivated makes no grant
// (design D5). workspaces is nil for every workspace, else 1 to
// MaxDeviceWorkspaces ids the caller checked. The person's expired device
// grants are removed on the way.
func (s *Store) CreateDeviceGrant(ctx context.Context, userID, device, scope string, workspaces []string, ended int64) (DeviceGrant, string, error) {
	if !ValidDeviceScope(scope) {
		return DeviceGrant{}, "", ErrInvalidScope
	}
	if workspaces != nil && (len(workspaces) == 0 || len(workspaces) > MaxDeviceWorkspaces) {
		return DeviceGrant{}, "", errors.New("a device is limited to between 1 and 50 workspaces")
	}
	now := s.now()
	plain := ids.Secret(32)
	// In the order they are read back, each once.
	workspaces = slices.Compact(slices.Sorted(slices.Values(workspaces)))
	g := DeviceGrant{
		ID: ids.New(), UserID: userID, Device: CleanDeviceName(device), Scope: scope, Workspaces: workspaces,
		RefreshExpiresAt: now.Add(RefreshTTL).UnixMilli(), CreatedAt: now.UnixMilli(), LastUsedAt: now.UnixMilli(),
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return DeviceGrant{}, "", err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `DELETE FROM device_sign_in_grant WHERE user_id = ? AND refresh_expires_at < ?`, userID, g.CreatedAt); err != nil {
		return DeviceGrant{}, "", err
	}
	// A deleted or deactivated account gets no grant, nor does an approval
	// older than an ending: one statement, so it comes before the ending, which
	// then deletes the grant, or after it and is refused.
	res, err := tx.ExecContext(ctx, `INSERT INTO device_sign_in_grant(id,user_id,device,scope,refresh_hash,refresh_expires_at,created_at,last_used_at)
		SELECT ?,?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)
		AND NOT EXISTS (SELECT 1 FROM user_status WHERE user_id = ? AND deactivated_at IS NOT NULL)
		AND COALESCE((SELECT n FROM device_sign_in_ended WHERE user_id = ?), 0) = ?`,
		g.ID, g.UserID, g.Device, g.Scope, refreshHash(plain), g.RefreshExpiresAt, g.CreatedAt, g.LastUsedAt, g.UserID, g.UserID, g.UserID, ended)
	if err != nil {
		return DeviceGrant{}, "", err
	}
	if n, err := res.RowsAffected(); err != nil {
		return DeviceGrant{}, "", err
	} else if n == 0 {
		return DeviceGrant{}, "", ErrNotFound
	}
	for _, ws := range workspaces {
		if _, err := tx.ExecContext(ctx, `INSERT INTO device_sign_in_grant_workspaces(grant_id,workspace_id) VALUES(?,?)`, g.ID, ws); err != nil {
			return DeviceGrant{}, "", err
		}
	}
	return g, plain, tx.Commit()
}

const deviceGrantCols = `g.id,g.user_id,g.device,g.scope,g.token_id,g.refresh_expires_at,g.created_at,g.last_used_at`

// DeviceGrantByRefresh resolves a plain refresh token that a grant holds now.
func (s *Store) DeviceGrantByRefresh(ctx context.Context, plain string) (DeviceGrant, error) {
	return s.scanDeviceGrant(ctx, s.db.QueryRowContext(ctx, `SELECT `+deviceGrantCols+` FROM device_sign_in_grant g WHERE g.refresh_hash = ?`, refreshHash(plain)))
}

// DeviceGrantByUsedRefresh resolves a refresh token a grant already exchanged.
func (s *Store) DeviceGrantByUsedRefresh(ctx context.Context, plain string) (DeviceGrant, error) {
	return s.scanDeviceGrant(ctx, s.db.QueryRowContext(ctx, `SELECT `+deviceGrantCols+` FROM device_sign_in_refresh_used u
		JOIN device_sign_in_grant g ON g.id = u.grant_id WHERE u.refresh_hash = ?`, refreshHash(plain)))
}

// DeviceGrantByID reads one grant.
func (s *Store) DeviceGrantByID(ctx context.Context, id string) (DeviceGrant, error) {
	return s.scanDeviceGrant(ctx, s.db.QueryRowContext(ctx, `SELECT `+deviceGrantCols+` FROM device_sign_in_grant g WHERE g.id = ?`, id))
}

// DeviceGrantByToken reads the grant whose access token is tokenID.
func (s *Store) DeviceGrantByToken(ctx context.Context, tokenID string) (DeviceGrant, error) {
	return s.scanDeviceGrant(ctx, s.db.QueryRowContext(ctx, `SELECT `+deviceGrantCols+` FROM device_sign_in_grant g WHERE g.token_id = ? AND g.token_id <> ''`, tokenID))
}

// DeviceGrantIDs is the ids of every grant of the person, expired ones included.
func (s *Store) DeviceGrantIDs(ctx context.Context, userID string) ([]string, error) {
	return store.AppendRows(ctx, s.db, nil, store.ScanString, `SELECT id FROM device_sign_in_grant WHERE user_id = ?`, userID)
}

// LiveDevice reports whether a device grant's refresh token may still be used.
func (s *Store) LiveDevice(g DeviceGrant) error {
	if g.RefreshExpiresAt < s.now().UnixMilli() {
		return ErrExpired
	}
	return nil
}

// RotateDeviceRefresh replaces the grant's refresh token plain with a new one
// and remembers plain as used, in one transaction: ErrReused when another
// request exchanged it first, ErrNotFound when the grant is gone.
func (s *Store) RotateDeviceRefresh(ctx context.Context, grantID, plain string) (string, error) {
	return s.rotate(ctx, deviceTables, grantID, plain)
}

// DeviceAnswer is an answer a device may not have received: the hash of the
// refresh token it carried and when its exchange or collection happened
// (device-lost-answer D1).
type DeviceAnswer struct {
	refreshHash string
	at          int64
}

// FirstDeviceAnswer is the answer that carried the refresh token of a new grant.
func FirstDeviceAnswer(g DeviceGrant, refresh string) DeviceAnswer {
	return DeviceAnswer{refreshHash: refreshHash(refresh), at: g.CreatedAt}
}

// AnswerRefreshAgain gives the grant a new refresh token for plain, which it
// exchanged before, while the answer to that exchange does not count as
// received (replaceAnswer). ErrReused when it does, or when the exchange left
// no successor, as on a row an older version wrote.
func (s *Store) AnswerRefreshAgain(ctx context.Context, grantID, plain string, deleteToken func(tx *sql.Tx, tokenID string) error) (string, error) {
	next, _, err := s.replaceAnswer(ctx, grantID, deleteToken, func(tx *sql.Tx) (a DeviceAnswer, err error) {
		// Read in the transaction: a parallel request may replace it first.
		err = tx.QueryRowContext(ctx, `SELECT successor, used_at FROM device_sign_in_refresh_used WHERE refresh_hash = ? AND grant_id = ?`,
			refreshHash(plain), grantID).Scan(&a.refreshHash, &a.at)
		return a, err
	})
	return next, err
}

// ReplaceFirstAnswer is AnswerRefreshAgain for the answer a that carried a new
// grant's first tokens. It returns the answer to replace next time: the new
// one, or a itself after an error, which replaced nothing.
func (s *Store) ReplaceFirstAnswer(ctx context.Context, grantID string, a DeviceAnswer, deleteToken func(tx *sql.Tx, tokenID string) error) (string, DeviceAnswer, error) {
	next, replaced, err := s.replaceAnswer(ctx, grantID, deleteToken, func(*sql.Tx) (DeviceAnswer, error) { return a, nil })
	if err != nil {
		return "", a, err
	}
	return next, replaced, nil
}

// replaceAnswer gives the grant a new refresh token in place of the one in an
// answer that did not arrive, and remembers that one as used without a
// successor, so its holder is found out when it comes back. The answer
// counts as received, and ErrReused is returned, when its refresh token was
// exchanged, when its access token was used, or when LostAnswerTTL has passed
// since its exchange. An access token that is older than the answer does not
// count: the answer's own was never attached. ErrNotFound when nothing is
// known of the answer. deleteToken deletes the grant's access token on the same
// transaction, so the lost pair stops working as one; the caller attaches a new
// one (SwapDeviceToken).
func (s *Store) replaceAnswer(ctx context.Context, grantID string, deleteToken func(tx *sql.Tx, tokenID string) error, answer func(*sql.Tx) (DeviceAnswer, error)) (string, DeviceAnswer, error) {
	now := s.now()
	next := ids.Secret(32)
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return "", DeviceAnswer{}, err
	}
	defer tx.Rollback()
	a, err := answer(tx)
	if errors.Is(err, sql.ErrNoRows) {
		return "", DeviceAnswer{}, ErrNotFound
	}
	if err != nil {
		return "", DeviceAnswer{}, err
	}
	var tokenID string
	err = tx.QueryRowContext(ctx, `UPDATE device_sign_in_grant SET refresh_hash = ?, refresh_expires_at = ?
		WHERE id = ? AND refresh_hash = ? AND ? > ?
		AND NOT EXISTS (SELECT 1 FROM api_tokens t WHERE t.id = device_sign_in_grant.token_id AND t.created_at >= ? AND t.last_used_at IS NOT NULL)
		RETURNING token_id`,
		refreshHash(next), now.Add(RefreshTTL).UnixMilli(), grantID, a.refreshHash, a.at, now.Add(-LostAnswerTTL).UnixMilli(), a.at).Scan(&tokenID)
	if errors.Is(err, sql.ErrNoRows) {
		return "", DeviceAnswer{}, ErrReused
	}
	if err != nil {
		return "", DeviceAnswer{}, err
	}
	if tokenID != "" {
		if _, err := tx.ExecContext(ctx, `UPDATE device_sign_in_grant SET token_id = '' WHERE id = ?`, grantID); err != nil {
			return "", DeviceAnswer{}, err
		}
		if err := deleteToken(tx, tokenID); err != nil {
			return "", DeviceAnswer{}, err
		}
	}
	// The tokens the device sent before now point at the newest answer, so a
	// second lost answer is answered again.
	if _, err := tx.ExecContext(ctx, `UPDATE device_sign_in_refresh_used SET successor = ? WHERE grant_id = ? AND successor = ?`,
		refreshHash(next), grantID, a.refreshHash); err != nil {
		return "", DeviceAnswer{}, err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO device_sign_in_refresh_used(refresh_hash,grant_id,used_at) VALUES(?,?,?)
		ON CONFLICT(refresh_hash) DO NOTHING`, a.refreshHash, grantID, now.UnixMilli()); err != nil {
		return "", DeviceAnswer{}, err
	}
	if err := tx.Commit(); err != nil {
		return "", DeviceAnswer{}, err
	}
	return next, DeviceAnswer{refreshHash: refreshHash(next), at: a.at}, nil
}

// SwapDeviceToken records the access token an exchange or a refresh minted,
// replacing previous, and the time of use. False when the grant no longer
// holds previous or is gone: the caller drops the token it minted. deleteToken
// deletes previous on the same transaction: only the grant says that a token is
// a device's, so one it no longer names must not go on working (design D5).
func (s *Store) SwapDeviceToken(ctx context.Context, grantID, previous, tokenID string, deleteToken func(tx *sql.Tx, tokenID string) error) (bool, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, `UPDATE device_sign_in_grant SET token_id = ?, last_used_at = ? WHERE id = ? AND token_id = ?`,
		tokenID, s.now().UnixMilli(), grantID, previous)
	if err != nil {
		return false, err
	}
	if n, err := res.RowsAffected(); err != nil || n == 0 {
		return false, err
	}
	if previous != "" {
		if err := deleteToken(tx, previous); err != nil {
			return false, err
		}
	}
	if err := tx.Commit(); err != nil {
		return false, err
	}
	return true, nil
}

// RevokeDeviceGrant ends one of userID's grants and deletes its access token in
// one transaction, as RevokeGrant does. ErrNotFound for a grant that is not the
// person's.
func (s *Store) RevokeDeviceGrant(ctx context.Context, userID, grantID string, deleteToken func(tx *sql.Tx, tokenID string) error) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var tokenID string
	err = tx.QueryRowContext(ctx, `DELETE FROM device_sign_in_grant WHERE id = ? AND user_id = ? RETURNING token_id`, grantID, userID).Scan(&tokenID)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil {
		return err
	}
	if tokenID != "" {
		if err := deleteToken(tx, tokenID); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// DeviceGrants lists a person's signed-in devices, most recently used first.
// The last use is the later of the grant's last exchange and its access
// token's last request.
func (s *Store) DeviceGrants(ctx context.Context, userID string) ([]DeviceGrant, error) {
	list, err := store.AppendRows(ctx, s.db, []DeviceGrant{}, func(row store.Scanner) (DeviceGrant, error) {
		var g DeviceGrant
		err := row.Scan(&g.ID, &g.UserID, &g.Device, &g.Scope, &g.TokenID, &g.RefreshExpiresAt, &g.CreatedAt, &g.LastUsedAt)
		return g, err
	}, `SELECT g.id,g.user_id,g.device,g.scope,g.token_id,g.refresh_expires_at,g.created_at,
		MAX(g.last_used_at, COALESCE(t.last_used_at, 0)) AS used
		FROM device_sign_in_grant g LEFT JOIN api_tokens t ON t.id = g.token_id
		WHERE g.user_id = ? AND g.refresh_expires_at >= ? ORDER BY used DESC, g.id`, userID, s.now().UnixMilli())
	if err != nil {
		return nil, err
	}
	for i := range list {
		if list[i].Workspaces, err = s.deviceWorkspaces(ctx, list[i].ID); err != nil {
			return nil, err
		}
	}
	return list, nil
}

// deviceWorkspaces is the workspaces a grant is limited to, nil for every one.
func (s *Store) deviceWorkspaces(ctx context.Context, grantID string) ([]string, error) {
	return store.AppendRows(ctx, s.db, nil, store.ScanString, `SELECT workspace_id FROM device_sign_in_grant_workspaces WHERE grant_id = ? ORDER BY workspace_id`, grantID)
}

func (s *Store) scanDeviceGrant(ctx context.Context, row store.Scanner) (DeviceGrant, error) {
	var g DeviceGrant
	if err := row.Scan(&g.ID, &g.UserID, &g.Device, &g.Scope, &g.TokenID, &g.RefreshExpiresAt, &g.CreatedAt, &g.LastUsedAt); err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return DeviceGrant{}, ErrNotFound
		}
		return DeviceGrant{}, err
	}
	ws, err := s.deviceWorkspaces(ctx, g.ID)
	g.Workspaces = ws
	return g, err
}
