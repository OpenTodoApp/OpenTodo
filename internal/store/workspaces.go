package store

import (
	"context"
	"database/sql"
	"fmt"

	"github.com/OpenTodoApp/opentodo/internal/ids"
)

// DefaultWorkspaceName is the name of every account's default workspace until
// it is renamed (OpenSpec change workspaces); clients translate it.
const DefaultWorkspaceName = "Personal"

// DefaultWorkspaceID is the id of userID's default workspace: derived, so it
// needs no lookup (workspaces design D4).
func DefaultWorkspaceID(userID string) string { return ids.NameID("workspace", userID) }

// Execer is the part of *sql.DB and *sql.Tx that EnsureDefaultWorkspace needs.
type Execer interface {
	ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error)
}

// CoreFeatures is the features map a new account's default workspace starts
// with (OpenSpec change simple-core, issue #2746): the core only, every other
// switchable feature off. Calendar stays on: it is a primary destination. The
// ids are internal/sync's workspace feature ids.
const CoreFeatures = `{"focus":false,"habits":false,"locations":false,"notes":false,"reviews":false,"routines":false,"time-tracking":false}`

// StartWithCore stores CoreFeatures on userID's default workspace; account
// creation calls it right after EnsureDefaultWorkspace, in the same transaction.
func StartWithCore(ctx context.Context, q Execer, userID string) error {
	if _, err := q.ExecContext(ctx, `UPDATE workspaces SET features = ? WHERE id = ?`, CoreFeatures, DefaultWorkspaceID(userID)); err != nil {
		return fmt.Errorf("start with the core: %w", err)
	}
	return nil
}

// EnsureDefaultWorkspace creates userID's default workspace and its owner row
// when they are missing; account creation calls it in the same transaction as
// the users row. Running it again changes nothing.
func EnsureDefaultWorkspace(ctx context.Context, q Execer, userID string, nowMs int64) error {
	id := DefaultWorkspaceID(userID)
	if _, err := q.ExecContext(ctx, `INSERT OR IGNORE INTO workspaces(id,kind,owner_id,name,created_at) VALUES(?,'default',?,?,?)`,
		id, userID, DefaultWorkspaceName, nowMs); err != nil {
		return fmt.Errorf("create default workspace: %w", err)
	}
	if _, err := q.ExecContext(ctx, `INSERT OR IGNORE INTO workspace_members(workspace_id,user_id,role,created_at) VALUES(?,?,'owner',?)`,
		id, userID, nowMs); err != nil {
		return fmt.Errorf("create default workspace member: %w", err)
	}
	return nil
}

// migrateWorkspaces is the part of migration 0045_workspaces that SQL cannot
// do, run on every open once the tables exist: it gives every account without
// one its default workspace. One query when there is nothing to do.
func migrateWorkspaces(ctx context.Context, db *sql.DB) error {
	var hasTable int
	if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'workspaces'`).Scan(&hasTable); err != nil || hasTable == 0 {
		return err
	}
	missing, err := AppendRows(ctx, db, nil, ScanString, `SELECT u.id FROM users u
		WHERE NOT EXISTS (SELECT 1 FROM workspaces w WHERE w.owner_id = u.id AND w.kind = 'default') ORDER BY u.id`)
	if err != nil || len(missing) == 0 {
		return err
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	now := NowMillis()
	for _, id := range missing {
		if err := EnsureDefaultWorkspace(ctx, tx, id, now); err != nil {
			return err
		}
	}
	return tx.Commit()
}
