package agenttools

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
)

// AccessSetting and PeopleSetting name the per-user switches in settings.changed audit events.
const (
	AccessSetting = "agent.writes"
	PeopleSetting = "agent.people"
)

// Grants are a user's switches: AI apps may make changes, and may see the
// people the user keeps (OpenSpec change people, design D8).
type Grants struct{ Writes, People bool }

// Access stores each user's switches (mcp-write-tools D3) in user_agent_access. No row means off. It is account state,
// not an op: never synced, exported or changed by an assistant.
type Access struct {
	db  *sql.DB
	now func() time.Time
}

// NewAccess wires the switch over the database.
func NewAccess(db *sql.DB) *Access { return &Access{db: db, now: time.Now} }

// Grants reports the user's switches. Errors read as off at call sites.
func (a *Access) Grants(ctx context.Context, userID string) (Grants, error) {
	return readGrants(ctx, a.db, userID)
}

func readGrants(ctx context.Context, q interface {
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}, userID string) (Grants, error) {
	var g Grants
	err := q.QueryRowContext(ctx, `SELECT allow_writes, allow_people FROM user_agent_access WHERE user_id = ?`, userID).Scan(&g.Writes, &g.People)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return Grants{}, fmt.Errorf("read agent access: %w", err)
	}
	return g, nil
}

// AllowsWrites reports whether the user lets AI apps make changes.
func (a *Access) AllowsWrites(ctx context.Context, userID string) (bool, error) {
	g, err := a.Grants(ctx, userID)
	return g.Writes, err
}

// Set changes the user's own switches (nil: as it is) and, for each that
// changes, records settings.changed in the same transaction.
func (a *Access) Set(ctx context.Context, userID string, writes, people *bool, rec *audit.Recorder) (Grants, error) {
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return Grants{}, err
	}
	defer tx.Rollback()
	old, err := readGrants(ctx, tx, userID)
	if err != nil {
		return Grants{}, err
	}
	next := old
	if writes != nil {
		next.Writes = *writes
	}
	if people != nil {
		next.People = *people
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO user_agent_access(user_id, allow_writes, allow_people, updated_at) VALUES(?,?,?,?)
		ON CONFLICT(user_id) DO UPDATE SET allow_writes = excluded.allow_writes, allow_people = excluded.allow_people, updated_at = excluded.updated_at`,
		userID, next.Writes, next.People, a.now().UnixMilli()); err != nil {
		return Grants{}, fmt.Errorf("store agent access: %w", err)
	}
	for _, c := range []struct {
		setting  string
		old, new bool
	}{{AccessSetting, old.Writes, next.Writes}, {PeopleSetting, old.People, next.People}} {
		if c.old == c.new || rec == nil {
			continue
		}
		if err := rec.RecordTx(ctx, tx, audit.SettingsChanged(userID, c.setting, fmt.Sprint(c.old), fmt.Sprint(c.new))); err != nil {
			return Grants{}, err
		}
	}
	return next, tx.Commit()
}
