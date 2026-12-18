package calfeed

import (
	"context"
	"database/sql"
	"errors"
	"slices"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Subscriptions shared with a workspace (OpenSpec change workspace-calendars):
// a person shares one of theirs, its members read it, and only the person
// changes it or sees its address.

var (
	// ErrNotYours: the subscription is shared with the reader, who may not change it.
	ErrNotYours = errors.New("calendar subscription belongs to someone else")
	// ErrWorkspace: the user is not a member of the workspace, or it does not exist.
	ErrWorkspace = errors.New("workspace not found")
)

// Reader is who reads subscriptions: an account and, for a token limited to
// workspaces, those workspaces (nil: no limit). A limited reader reaches only
// what is shared with one of them, not even the account's own calendars (D4).
type Reader struct {
	UserID     string
	Workspaces []string
}

// Limited reports whether r reaches only some workspaces.
func (r Reader) Limited() bool { return r.Workspaces != nil }

// Reaches reports whether r may share with the workspace.
func (r Reader) Reaches(workspaceID string) bool {
	if !r.Limited() {
		return true
	}
	return slices.Contains(r.Workspaces, workspaceID)
}

// sharedWith is the condition that row cs is shared with a workspace that both
// the reader and the one who shared it are in now (D2).
const sharedWith = `EXISTS (SELECT 1 FROM calendar_subscription_workspaces cw
	JOIN workspaces w ON w.id = cw.workspace_id AND w.deleted_at IS NULL
	JOIN workspace_members me ON me.workspace_id = cw.workspace_id AND me.user_id = ?
	JOIN workspace_members own ON own.workspace_id = cw.workspace_id AND own.user_id = cs.user_id
	WHERE cw.subscription_id = cs.id`

// visible is the condition on calendar_subscriptions aliased cs for what r may
// read, with its arguments.
func (r Reader) visible() (string, []any) {
	if !r.Limited() {
		return `(cs.user_id = ? OR ` + sharedWith + `))`, []any{r.UserID, r.UserID}
	}
	args := []any{r.UserID}
	for _, id := range r.Workspaces {
		args = append(args, id)
	}
	in := strings.TrimSuffix(strings.Repeat("?,", len(r.Workspaces)), ",")
	return sharedWith + ` AND cw.workspace_id IN (` + in + `))`, args
}

// view marks what r may know of a subscription: its address is for its owner.
func (r Reader) view(s Subscription) Subscription {
	s.Mine = s.UserID == r.UserID
	if !s.Mine {
		// A device calendar's ids and hash are its owner's device's (device-calendars D1).
		s.URL, s.DeviceID, s.DeviceCalendarID, s.UploadHash = "", "", "", ""
	}
	return s
}

// Own returns a subscription r may change: ErrNotYours for one that is shared
// with r, ErrNotFound for any other.
func (s *Store) Own(ctx context.Context, r Reader, id string) (*Subscription, error) {
	sub, err := s.Get(ctx, r, id)
	if err != nil {
		return nil, err
	}
	if !sub.Mine {
		return nil, ErrNotYours
	}
	return sub, nil
}

// share sets or, with "", removes the workspace of one of the user's
// subscriptions; ErrWorkspace for one they are not in.
func (s *Store) share(ctx context.Context, tx *sql.Tx, userID, id, workspaceID string) error {
	if workspaceID == "" {
		_, err := tx.ExecContext(ctx, `DELETE FROM calendar_subscription_workspaces WHERE subscription_id = ?`, id)
		return err
	}
	var n int
	if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM workspace_members m JOIN workspaces w ON w.id = m.workspace_id AND w.deleted_at IS NULL
		WHERE m.workspace_id = ? AND m.user_id = ?`, workspaceID, userID).Scan(&n); err != nil {
		return err
	}
	if n == 0 {
		return ErrWorkspace
	}
	_, err := tx.ExecContext(ctx, `INSERT INTO calendar_subscription_workspaces(subscription_id, workspace_id, created_at) VALUES(?,?,?)
		ON CONFLICT(subscription_id) DO UPDATE SET workspace_id = excluded.workspace_id`, id, workspaceID, s.now().UnixMilli())
	return err
}

// Audience lists who reads a subscription now: its owner and, while it is
// shared, the workspace's members.
func (s *Store) Audience(ctx context.Context, id string) ([]string, error) {
	return store.AppendRows(ctx, s.db, nil, store.ScanString, `SELECT user_id FROM calendar_subscriptions WHERE id = ?
		UNION SELECT m.user_id FROM calendar_subscriptions cs
			JOIN calendar_subscription_workspaces cw ON cw.subscription_id = cs.id
			JOIN workspaces w ON w.id = cw.workspace_id AND w.deleted_at IS NULL
			JOIN workspace_members own ON own.workspace_id = cw.workspace_id AND own.user_id = cs.user_id
			JOIN workspace_members m ON m.workspace_id = cw.workspace_id
			WHERE cs.id = ?`, id, id)
}
