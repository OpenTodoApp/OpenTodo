package rules

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/ruleval"
	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Run log bounds (spec "Run log"): failed runs are kept longer (routines-engine D10).
const (
	KeepRuns          = 100
	KeepRunsFor       = 30 * 24 * time.Hour
	KeepFailedRunsFor = 90 * 24 * time.Hour
)

// Run outcomes (spec "Run log").
const (
	OutcomePending        = "pending"
	OutcomeApplied        = "applied"
	OutcomeAlreadyMatched = "already_matched"
	OutcomeSkipped        = "skipped"
	OutcomeStopped        = "stopped"
	OutcomeFailed         = "failed"
	OutcomePartial        = "partial"
	// OutcomeEnded is a routine stopped by its Stop step (routines-engine D4).
	OutcomeEnded = "ended"
)

// Run sources (routines-engine D7).
const (
	SourceEvent    = "event"
	SourceSchedule = "schedule"
	SourceDue      = "due"
	SourceManual   = "manual"
	SourceMCP      = "mcp"
	SourceTest     = "test"
)

// sourceOf is the source a run key implies (event, schedule or due).
func sourceOf(key string) string {
	switch {
	case strings.HasPrefix(key, "sched:"):
		return SourceSchedule
	case strings.HasPrefix(key, "due:"), strings.HasPrefix(key, "overdue:"):
		return SourceDue
	case strings.HasPrefix(key, "manual:"):
		return SourceManual
	}
	return SourceEvent
}

// PausedRunaway is the server's pause of a rule that ran too often (design D8).
const PausedRunaway = "runaway"

// Event is one queued trigger occurrence: a task event from a committed batch,
// or a time trigger the scheduler found (RuleID and Occurrence set).
type Event struct {
	ID     int64
	UserID string
	RuleID string
	TaskID string
	// NoteID is a note event's standalone note (notes-in-routines), kept in
	// the task_id column as "note:<id>".
	NoteID     string
	Kind       string
	LabelID    string
	ProjectID  string
	SectionID  string
	Origin     string
	Occurrence string
	Depth      int
	CreatedAt  int64
	// ForProject marks an event for one shared project's routines only
	// (routines-shared D3): UserID is then their run-as person.
	ForProject string
	// Fields are the task.changed trigger fields an edit changed
	// (task-changed-trigger D3), kept comma-separated in the fields column.
	Fields []string
}

// Run is one row of a rule's run log (ids, counts and codes, never content).
type Run struct {
	ID            int64  `json:"id"`
	RunID         string `json:"run_id"`
	RuleID        string `json:"rule_id"`
	OccurrenceKey string `json:"occurrence"`
	TaskID        string `json:"task_id,omitempty"`
	// NoteID is the standalone note a note routine ran on (notes-in-routines).
	NoteID     string          `json:"note_id,omitempty"`
	At         int64           `json:"at"`
	Outcome    string          `json:"outcome"`
	Reason     string          `json:"reason,omitempty"`
	Changes    json.RawMessage `json:"changes"`
	Depth      int             `json:"depth"`
	Source     string          `json:"source"`
	RunAs      string          `json:"run_as"`
	Test       bool            `json:"test"`
	StepsCount int             `json:"steps_count"`
	Writes     int             `json:"writes"`
	DurationMs int64           `json:"duration_ms"`
	UndoneAt   *int64          `json:"undone_at"`
	FailedStep int             `json:"failed_step"`
	// Tokens are the run's AI tokens; AIAuto marks an AI result applied
	// without asking; Proposal is the run's proposal (routines-ai-step).
	Tokens   int64     `json:"tokens"`
	AIAuto   bool      `json:"ai_auto"`
	Proposal *Proposal `json:"proposal,omitempty"`
	// DeviceID is the device a run of an encrypted account was sent to (D7).
	DeviceID string `json:"device_id,omitempty"`
	// Steps are the run's step records (one run's answer only).
	Steps []StepRecord `json:"steps,omitempty"`
	// ProjectID is a shared routine's project: every member sees the run
	// (routines-shared D7).
	ProjectID string `json:"project_id,omitempty"`
	// Blocks are what the run's Ask AI steps showed under their answer, as
	// kinds and parameters (assistant-routine-blocks D1).
	Blocks []RunBlock `json:"blocks,omitempty"`
}

// State is a rule's server state: its watermark for time triggers, the
// server's pause and the per-minute refusals of the last hour.
type State struct {
	Watermark    int64
	PausedReason string
	Refusals     []int64
	// RunAs is a shared routine's run-as person, the author of the winning
	// enabled: true (routines-shared D4), since RunAsSince; PausedBy names
	// the member whose edit paused it (D5).
	RunAs      string
	RunAsSince int64
	PausedBy   string
}

// Store is the engine's tables (migration 0043_rules_engine.sql).
type Store struct {
	db  *sql.DB
	now func() time.Time
}

// NewStore wraps the server database.
func NewStore(db *sql.DB) *Store { return &Store{db: db, now: time.Now} }

// SetClock replaces the store's clock (tests).
func (s *Store) SetClock(now func() time.Time) { s.now = now }

// Enqueue inserts events in order.
func (s *Store) Enqueue(ctx context.Context, events []Event) error {
	if len(events) == 0 {
		return nil
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	now := s.now().UnixMilli()
	for _, e := range events {
		if e.Depth < 1 {
			e.Depth = 1
		}
		subject := e.TaskID
		if e.NoteID != "" {
			subject = noteSubject(e.NoteID)
		}
		if e.Kind == ruleval.NoteEdited {
			// One wait per note: a newer edit replaces the older one (D2).
			if _, err := tx.ExecContext(ctx, `DELETE FROM rule_events WHERE kind = ? AND user_id = ? AND task_id = ? AND for_project = ?`,
				e.Kind, e.UserID, subject, e.ForProject); err != nil {
				return err
			}
		}
		if _, err := tx.ExecContext(ctx, `INSERT INTO rule_events (user_id, rule_id, task_id, kind, label_id, project_id, section_id, origin, occurrence, depth, created_at, for_project, fields)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, e.UserID, e.RuleID, subject, e.Kind, e.LabelID, e.ProjectID, e.SectionID, e.Origin, e.Occurrence, e.Depth, now, e.ForProject, strings.Join(e.Fields, ",")); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// Take returns up to limit queued events, oldest first (so one user's events
// keep the order of their batches).
func (s *Store) Take(ctx context.Context, limit int) ([]Event, error) {
	return store.AppendRows(ctx, s.db, nil, scanEvent, `SELECT id, user_id, rule_id, task_id, kind, label_id, project_id, section_id, origin, occurrence, depth, created_at, for_project, fields
		FROM rule_events WHERE kind != ? OR created_at <= ? ORDER BY id LIMIT ?`, ruleval.NoteEdited, s.now().Add(-NoteEditQuiet).UnixMilli(), limit)
}

func scanEvent(row store.Scanner) (Event, error) {
	var e Event
	var fields string
	if err := row.Scan(&e.ID, &e.UserID, &e.RuleID, &e.TaskID, &e.Kind, &e.LabelID, &e.ProjectID, &e.SectionID, &e.Origin, &e.Occurrence, &e.Depth, &e.CreatedAt, &e.ForProject, &fields); err != nil {
		return e, err
	}
	if fields != "" {
		e.Fields = strings.Split(fields, ",")
	}
	e.TaskID, e.NoteID = splitSubject(e.TaskID)
	return e, nil
}

// Done removes a processed event.
func (s *Store) Done(ctx context.Context, id int64) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM rule_events WHERE id = ?`, id)
	return err
}

// Pending counts the queued events (tests, the status line).
func (s *Store) Pending(ctx context.Context) (int, error) {
	var n int
	err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM rule_events WHERE kind != ? OR created_at <= ?`, ruleval.NoteEdited, s.now().Add(-NoteEditQuiet).UnixMilli()).Scan(&n)
	return n, err
}

// NextNoteEdit is when the oldest waiting note.edited event is due (D2).
func (s *Store) NextNoteEdit(ctx context.Context) (time.Time, bool, error) {
	var at sql.NullInt64
	if err := s.db.QueryRowContext(ctx, `SELECT MIN(created_at) FROM rule_events WHERE kind = ?`, ruleval.NoteEdited).Scan(&at); err != nil || !at.Valid {
		return time.Time{}, false, err
	}
	return time.UnixMilli(at.Int64).Add(NoteEditQuiet), true, nil
}

// Claim records a run's key with outcome pending. It reports false, and
// changes nothing, when the key was already recorded: a replayed event, a
// retried pass or an overlapping one (spec "Idempotent runs").
func (s *Store) Claim(ctx context.Context, userID string, r Run) (int64, bool, error) {
	if r.Depth < 1 {
		r.Depth = 1
	}
	if r.RunID == "" {
		r.RunID = ids.New()
	}
	if r.Source == "" {
		r.Source = sourceOf(r.OccurrenceKey)
	}
	if r.RunAs == "" {
		r.RunAs = userID
	}
	res, err := s.db.ExecContext(ctx, `INSERT OR IGNORE INTO rule_runs (rule_id, user_id, occurrence_key, task_id, at, outcome, reason, changes_json, depth, run_id, source, run_as, test, project_id)
		VALUES (?, ?, ?, ?, ?, ?, '', '[]', ?, ?, ?, ?, ?, ?)`, r.RuleID, userID, r.OccurrenceKey, r.TaskID, s.now().UnixMilli(), OutcomePending, r.Depth,
		r.RunID, r.Source, r.RunAs, r.Test, r.ProjectID)
	if err != nil {
		return 0, false, err
	}
	n, _ := res.RowsAffected()
	if n == 0 {
		// A run left pending by a crash between the claim and the write is
		// resumed: its ops have derived ids, so what was written is a duplicate.
		var id int64
		var outcome string
		err := s.db.QueryRowContext(ctx, `SELECT id, outcome FROM rule_runs WHERE rule_id = ? AND occurrence_key = ?`, r.RuleID, r.OccurrenceKey).Scan(&id, &outcome)
		if err != nil || outcome != OutcomePending {
			return 0, false, err
		}
		return id, true, nil
	}
	id, err := res.LastInsertId()
	return id, true, err
}

// Finish sets a claimed run's outcome.
func (s *Store) Finish(ctx context.Context, id int64, outcome, reason string, changes any) error {
	if changes == nil {
		changes = []any{}
	}
	b, err := json.Marshal(changes)
	if err != nil {
		return err
	}
	_, err = s.db.ExecContext(ctx, `UPDATE rule_runs SET outcome = ?, reason = ?, changes_json = ? WHERE id = ?`, outcome, reason, string(b), id)
	return err
}

// Record inserts a finished run in one step (limits, stops: nothing to write).
func (s *Store) Record(ctx context.Context, userID string, r Run) error {
	id, ok, err := s.Claim(ctx, userID, r)
	if err != nil || !ok {
		return err
	}
	return s.Finish(ctx, id, r.Outcome, r.Reason, nil)
}

// runColumns are the columns scanRun reads.
const runColumns = `id, rule_id, occurrence_key, task_id, at, outcome, reason, changes_json, depth, run_id, source, run_as, test, steps_count, writes, duration_ms, undone_at, failed_step, tokens, ai_auto, device_id, project_id, blocks_json`

// runs lists the runs query selects (runColumns), never nil.
func (s *Store) runs(ctx context.Context, query string, args ...any) ([]Run, error) {
	return store.AppendRows(ctx, s.db, []Run{}, scanRun, query, args...)
}

func scanRun(row store.Scanner) (Run, error) {
	var r Run
	var changes, blocks string
	var undone sql.NullInt64
	if err := row.Scan(&r.ID, &r.RuleID, &r.OccurrenceKey, &r.TaskID, &r.At, &r.Outcome, &r.Reason, &changes, &r.Depth,
		&r.RunID, &r.Source, &r.RunAs, &r.Test, &r.StepsCount, &r.Writes, &r.DurationMs, &undone, &r.FailedStep, &r.Tokens, &r.AIAuto, &r.DeviceID, &r.ProjectID, &blocks); err != nil {
		return r, err
	}
	r.Changes = json.RawMessage(changes)
	r.TaskID, r.NoteID = splitSubject(r.TaskID)
	r.Blocks = blocksOf(blocks)
	if undone.Valid {
		r.UndoneAt = &undone.Int64
	}
	return r, nil
}

// Runs lists a rule's runs, newest first.
func (s *Store) Runs(ctx context.Context, ruleID string, limit int) ([]Run, error) {
	return s.runs(ctx, `SELECT `+runColumns+` FROM rule_runs WHERE rule_id = ? ORDER BY at DESC, id DESC LIMIT ?`, ruleID, limit)
}

// Summary is a rule's last run time and its run count for the last 7 days.
type Summary struct {
	LastRun int64 `json:"last_run,omitempty"`
	Week    int   `json:"runs_7d"`
}

// Summaries returns the run summary of every rule a user sees that has runs
// (their own, and their projects' shared routines).
func (s *Store) Summaries(ctx context.Context, userID string) (map[string]Summary, error) {
	since := s.now().Add(-7 * 24 * time.Hour).UnixMilli()
	rows, err := s.db.QueryContext(ctx, `SELECT rule_id, MAX(at), SUM(CASE WHEN at >= ? AND outcome IN ('applied', 'partial') THEN 1 ELSE 0 END)
		FROM rule_runs WHERE `+visibleRuns+` AND outcome != 'pending' GROUP BY rule_id`, since, userID, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]Summary{}
	for rows.Next() {
		var id string
		var sum Summary
		if err := rows.Scan(&id, &sum.LastRun, &sum.Week); err != nil {
			return nil, err
		}
		out[id] = sum
	}
	return out, rows.Err()
}

// State reads a rule's state; a rule without a row has the zero state.
func (s *Store) State(ctx context.Context, ruleID string) (State, bool, error) {
	var st State
	var refusals string
	err := s.db.QueryRowContext(ctx, `SELECT watermark_ms, paused_reason, refusals, run_as, run_as_since, paused_by FROM rule_state WHERE rule_id = ?`, ruleID).Scan(
		&st.Watermark, &st.PausedReason, &refusals, &st.RunAs, &st.RunAsSince, &st.PausedBy)
	if errors.Is(err, sql.ErrNoRows) {
		return State{}, false, nil
	}
	if err != nil {
		return State{}, false, err
	}
	_ = json.Unmarshal([]byte(refusals), &st.Refusals)
	return st, true, nil
}

// SaveState writes a rule's state.
func (s *Store) SaveState(ctx context.Context, ruleID, userID string, st State) error {
	if st.Refusals == nil {
		st.Refusals = []int64{}
	}
	b, _ := json.Marshal(st.Refusals)
	_, err := s.db.ExecContext(ctx, `INSERT INTO rule_state (rule_id, user_id, watermark_ms, paused_reason, refusals, run_as, run_as_since, paused_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(rule_id) DO UPDATE SET watermark_ms = excluded.watermark_ms, paused_reason = excluded.paused_reason, refusals = excluded.refusals,
		run_as = excluded.run_as, run_as_since = excluded.run_as_since, paused_by = excluded.paused_by`,
		ruleID, userID, st.Watermark, st.PausedReason, string(b), st.RunAs, st.RunAsSince, st.PausedBy)
	return err
}

// Paused lists the server-paused rules a user sees with their reasons: their
// own, and the shared routines of their projects (routines-shared).
func (s *Store) Paused(ctx context.Context, userID string) (map[string]string, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT rule_id, paused_reason FROM rule_state WHERE paused_reason != '' AND (user_id = ? OR rule_id IN (
		SELECT f.entity_id FROM scope_fields f JOIN project_members m ON f.scope_id = 'project:' || m.project_id
		WHERE m.user_id = ? AND f.entity = 'rule' AND f.field = 'enabled'))`, userID, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]string{}
	for rows.Next() {
		var id, reason string
		if err := rows.Scan(&id, &reason); err != nil {
			return nil, err
		}
		out[id] = reason
	}
	return out, rows.Err()
}

// UserPaused reports whether a user paused all their rules.
func (s *Store) UserPaused(ctx context.Context, userID string) (bool, error) {
	var n int
	err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM user_rules_paused WHERE user_id = ?`, userID).Scan(&n)
	return n > 0, err
}

// SetUserPaused pauses or resumes all of a user's rules.
func (s *Store) SetUserPaused(ctx context.Context, userID string, paused bool) error {
	if !paused {
		_, err := s.db.ExecContext(ctx, `DELETE FROM user_rules_paused WHERE user_id = ?`, userID)
		return err
	}
	_, err := s.db.ExecContext(ctx, `INSERT OR IGNORE INTO user_rules_paused (user_id, paused_at) VALUES (?, ?)`, userID, s.now().UnixMilli())
	return err
}

// Prune keeps each rule's newest KeepRuns runs younger than KeepRunsFor. A
// failed run stays until the user's seen marker passed it and then
// KeepSeenFailedFor more, and at most KeepFailedRunsFor (routines-editor D12);
// step records go with their run.
func (s *Store) Prune(ctx context.Context) (int64, error) {
	if err := s.markSeenFailures(ctx); err != nil {
		return 0, err
	}
	if err := s.expireProposals(ctx); err != nil {
		return 0, err
	}
	cutoff := s.now().Add(-KeepRunsFor).UnixMilli()
	failedCutoff := s.now().Add(-KeepFailedRunsFor).UnixMilli()
	seenCutoff := s.now().Add(-KeepSeenFailedFor).UnixMilli()
	res, err := s.db.ExecContext(ctx, `DELETE FROM rule_runs WHERE outcome != 'pending' AND (
		(outcome NOT IN (`+inboxFailed+`) AND at < ?) OR at < ?
		OR (outcome IN (`+inboxFailed+`) AND seen_at IS NOT NULL AND seen_at < ? AND at < ?)
		OR id IN (
		SELECT id FROM (SELECT id, outcome, ROW_NUMBER() OVER (PARTITION BY rule_id ORDER BY at DESC, id DESC) AS n FROM rule_runs) WHERE n > ? AND outcome NOT IN (`+inboxFailed+`)))`,
		cutoff, failedCutoff, seenCutoff, cutoff, KeepRuns)
	if err != nil {
		return 0, err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return 0, err
	}
	if _, err := s.db.ExecContext(ctx, `DELETE FROM rule_step_runs WHERE run_id NOT IN (SELECT run_id FROM rule_runs)`); err != nil {
		return n, err
	}
	return n, nil
}
