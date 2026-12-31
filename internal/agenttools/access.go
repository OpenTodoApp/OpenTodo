package agenttools

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode"

	"github.com/OpenTodoApp/opentodo/internal/audit"
)

// AccessSetting, PeopleSetting and InstructionsSetting name the per-user
// choices in settings.changed audit events.
const (
	AccessSetting       = "agent.writes"
	PeopleSetting       = "agent.people"
	InstructionsSetting = "agent.instructions"
)

// MaxInstructions is how many characters a user's instructions for AI apps may
// have: with the server's own they stay under the 2,048 some clients keep
// (mcp-custom-instructions D3).
const MaxInstructions = 1000

// Grants are a user's choices about AI apps: they may make changes, may see the
// people the user keeps (OpenSpec change people, design D8), and the text sent
// to each when it connects (mcp-custom-instructions). The text permits nothing.
type Grants struct {
	Writes, People bool
	Instructions   string
}

// GrantsPatch is a change to Grants; nil keeps what is there.
type GrantsPatch struct {
	Writes, People *bool
	Instructions   *string
}

// CleanInstructions is the stored form of a user's instructions: trimmed, line
// breaks as \n, without other control characters than tabs.
func CleanInstructions(s string) string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	return strings.TrimSpace(strings.Map(func(r rune) rune {
		if r != '\n' && r != '\t' && unicode.IsControl(r) {
			return -1
		}
		return r
	}, s))
}

// Access stores each user's choices (mcp-write-tools D3) in user_agent_access. No row means off and no text. It is account state,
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
	err := q.QueryRowContext(ctx, `SELECT allow_writes, allow_people, instructions FROM user_agent_access WHERE user_id = ?`, userID).Scan(&g.Writes, &g.People, &g.Instructions)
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

// Set changes the user's own choices and, for each that changes, records
// settings.changed in the same transaction, never with the instructions' text.
func (a *Access) Set(ctx context.Context, userID string, p GrantsPatch, rec *audit.Recorder) (Grants, error) {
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
	if p.Writes != nil {
		next.Writes = *p.Writes
	}
	if p.People != nil {
		next.People = *p.People
	}
	if p.Instructions != nil {
		next.Instructions = *p.Instructions
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO user_agent_access(user_id, allow_writes, allow_people, instructions, updated_at) VALUES(?,?,?,?,?)
		ON CONFLICT(user_id) DO UPDATE SET allow_writes = excluded.allow_writes, allow_people = excluded.allow_people,
			instructions = excluded.instructions, updated_at = excluded.updated_at`,
		userID, next.Writes, next.People, next.Instructions, a.now().UnixMilli()); err != nil {
		return Grants{}, fmt.Errorf("store agent access: %w", err)
	}
	for _, c := range []struct{ setting, old, new string }{
		{AccessSetting, fmt.Sprint(old.Writes), fmt.Sprint(next.Writes)},
		{PeopleSetting, fmt.Sprint(old.People), fmt.Sprint(next.People)},
	} {
		if err := recordChange(ctx, tx, rec, userID, c.setting, c.old, c.new); err != nil {
			return Grants{}, err
		}
	}
	if old.Instructions != next.Instructions {
		from, to := textState(old.Instructions), textState(next.Instructions)
		if from == to {
			to = "(changed)"
		}
		if err := recordChange(ctx, tx, rec, userID, InstructionsSetting, from, to); err != nil {
			return Grants{}, err
		}
	}
	return next, tx.Commit()
}

// textState stands for a text in the audit log: set, or empty.
func textState(s string) string {
	if s == "" {
		return ""
	}
	return "set"
}

func recordChange(ctx context.Context, tx *sql.Tx, rec *audit.Recorder, userID, setting, from, to string) error {
	if from == to || rec == nil {
		return nil
	}
	return rec.RecordTx(ctx, tx, audit.SettingsChanged(userID, setting, from, to))
}
