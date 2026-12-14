package a2a

import (
	"context"
	"database/sql"
	"errors"
	"time"
)

// Limits and pacing (OpenSpec change `a2a-dispatch`, spec "Connection limits per
// server", "Open delegations are polled with backoff"). "Open" means sent and not
// yet closed. A delegation over a limit waits in the queue; it is never dropped.
const (
	MaxOpenPerServer = 50
	MaxOpenPerAgent  = 10
	// MaxSendAttempts bounds retries of a send the agent never answered.
	MaxSendAttempts = 5
	// MaxPollFailures stops polling a delegation after this many failures in a row.
	MaxPollFailures = 10
	// PollBase is the first wait after a poll that changed nothing; it doubles up
	// to PollCap.
	PollBase = 30 * time.Second
	PollCap  = 15 * time.Minute
)

// QueuedState is a delegation's state before its first send.
const QueuedState = "queued"

// Connection is an agent account's outbound A2A connection (design D8). Its
// credential is in the secrets file, never here.
type Connection struct {
	AgentUserID     string
	CardURL         string
	EndpointURL     string
	ProtocolBinding string
	CredentialSet   bool
	Enabled         bool
	LastOKAt        int64
	LastError       string
	CreatedAt       int64
}

// Delegation is one task delegated to an agent account (design D2, D7).
type Delegation struct {
	// ID is the A2A messageId of every attempt.
	ID           string
	AgentUserID  string
	TaskID       string
	State        string
	A2ATaskID    string
	A2AContextID string
	Attempts     int
	LastError    string
	Transitions  int
	PollFailures int
	PollWaitMs   int64
	// RepliedThrough is the creation time of the newest human comment already sent to the agent.
	RepliedThrough int64
	NextDueAt      int64
	OpenedAt       int64
	// ClosedAt is 0 while the delegation is open.
	ClosedAt int64
}

// Sent reports whether the delegation reached the agent.
func (d Delegation) Sent() bool { return d.State != QueuedState }

// Store keeps connections and delegations in the server database. Server-side
// account data: never synced, never an op.
type Store struct {
	db  *sql.DB
	now func() time.Time
}

// NewStore is the store over db.
func NewStore(db *sql.DB) *Store { return &Store{db: db, now: time.Now} }

// SetClock replaces the clock (tests).
func (s *Store) SetClock(now func() time.Time) { s.now = now }

// Now is the store's clock.
func (s *Store) Now() time.Time { return s.now() }

// SaveConnection creates or replaces an agent account's connection.
func (s *Store) SaveConnection(ctx context.Context, c Connection) error {
	if c.ProtocolBinding == "" {
		c.ProtocolBinding = Binding
	}
	_, err := s.db.ExecContext(ctx, `INSERT INTO a2a_connections(agent_user_id,card_url,endpoint_url,protocol_binding,credential_set,enabled,last_ok_at,last_error,created_at)
		VALUES (?,?,?,?,?,?,?,?,?)
		ON CONFLICT(agent_user_id) DO UPDATE SET card_url=excluded.card_url, endpoint_url=excluded.endpoint_url, protocol_binding=excluded.protocol_binding,
		credential_set=excluded.credential_set, enabled=excluded.enabled, last_ok_at=excluded.last_ok_at, last_error=excluded.last_error`,
		c.AgentUserID, c.CardURL, c.EndpointURL, c.ProtocolBinding, b2i(c.CredentialSet), b2i(c.Enabled), nullInt(c.LastOKAt), c.LastError, c.CreatedAt)
	return err
}

// SaveConnectionOK records a successful exchange with the agent and clears its last error.
func (s *Store) SaveConnectionOK(ctx context.Context, c *Connection, now time.Time) error {
	_, err := s.db.ExecContext(ctx, `UPDATE a2a_connections SET last_ok_at = ?, last_error = '' WHERE agent_user_id = ?`,
		now.UnixMilli(), c.AgentUserID)
	return err
}

// Connection returns an agent account's connection, nil when it has none.
func (s *Store) Connection(ctx context.Context, agentID string) (*Connection, error) {
	var c Connection
	var cred, enabled int
	var lastOK sql.NullInt64
	err := s.db.QueryRowContext(ctx, `SELECT agent_user_id,card_url,endpoint_url,protocol_binding,credential_set,enabled,last_ok_at,last_error,created_at
		FROM a2a_connections WHERE agent_user_id = ?`, agentID).
		Scan(&c.AgentUserID, &c.CardURL, &c.EndpointURL, &c.ProtocolBinding, &cred, &enabled, &lastOK, &c.LastError, &c.CreatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	c.CredentialSet, c.Enabled, c.LastOKAt = cred == 1, enabled == 1, lastOK.Int64
	return &c, nil
}

// DeleteConnection removes a connection; its open delegations are closed by the
// caller (cancellation first, design D9).
// SetConnectionEnabled switches a connection on or off without touching its credential.
func (s *Store) SetConnectionEnabled(ctx context.Context, agentID string, enabled bool) error {
	_, err := s.db.ExecContext(ctx, `UPDATE a2a_connections SET enabled=? WHERE agent_user_id=?`, enabled, agentID)
	return err
}

func (s *Store) DeleteConnection(ctx context.Context, agentID string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM a2a_connections WHERE agent_user_id = ?`, agentID)
	return err
}

// Enqueue queues one delegation of taskID to agentID under id. It reports false
// when the task already has an open delegation to that agent (spec "Reassigning
// to the same agent queues nothing"): the partial unique index refuses it.
func (s *Store) Enqueue(ctx context.Context, id, agentID, taskID string) (bool, error) {
	now := s.now().UnixMilli()
	res, err := s.db.ExecContext(ctx, `INSERT OR IGNORE INTO a2a_delegations(id,agent_user_id,task_id,state,next_due_at,opened_at)
		VALUES (?,?,?,?,?,?)`, id, agentID, taskID, QueuedState, now, now)
	if err != nil {
		return false, err
	}
	n, err := res.RowsAffected()
	return n == 1, err
}

// OpenForTask lists the open delegations of a task (any agent).
func (s *Store) OpenForTask(ctx context.Context, taskID string) ([]Delegation, error) {
	return s.list(ctx, `WHERE task_id = ? AND closed_at IS NULL`, taskID)
}

// OpenForAgent lists the open delegations of an agent account.
func (s *Store) OpenForAgent(ctx context.Context, agentID string) ([]Delegation, error) {
	return s.list(ctx, `WHERE agent_user_id = ? AND closed_at IS NULL`, agentID)
}

// Due lists the open delegations whose next attempt is due, earliest first. The
// caller admits queued ones against the open limits with Admit.
func (s *Store) Due(ctx context.Context, limit int) ([]Delegation, error) {
	now := s.now().UnixMilli()
	return s.list(ctx, `WHERE closed_at IS NULL AND next_due_at <= ? AND agent_user_id IN
		(SELECT agent_user_id FROM a2a_connections WHERE enabled = 1 AND credential_set = 1)
		AND agent_user_id NOT IN (SELECT user_id FROM user_status WHERE deactivated_at IS NOT NULL) ORDER BY next_due_at LIMIT ?`, now, limit)
}

// NextDue is the earliest open delegation of an enabled connection; ok is false
// when there is none. The jobs leader uses it to schedule the worker.
func (s *Store) NextDue(ctx context.Context) (time.Time, bool, error) {
	var at sql.NullInt64
	err := s.db.QueryRowContext(ctx, `SELECT MIN(next_due_at) FROM a2a_delegations WHERE closed_at IS NULL AND agent_user_id IN
		(SELECT agent_user_id FROM a2a_connections WHERE enabled = 1 AND credential_set = 1)
		AND agent_user_id NOT IN (SELECT user_id FROM user_status WHERE deactivated_at IS NOT NULL)`).Scan(&at)
	if err != nil || !at.Valid {
		return time.Time{}, false, err
	}
	return time.UnixMilli(at.Int64), true, nil
}

// Admit keeps the due delegations that may be sent now. Sent ones are always
// admitted; queued ones only while the server and their agent are below their
// open limits, so an over-limit queue waits rather than being dropped (D10).
func (s *Store) Admit(ctx context.Context, due []Delegation) ([]Delegation, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT agent_user_id, COUNT(*) FROM a2a_delegations
		WHERE closed_at IS NULL AND state <> ? GROUP BY agent_user_id`, QueuedState)
	if err != nil {
		return nil, err
	}
	perAgent := map[string]int{}
	total := 0
	for rows.Next() {
		var agent string
		var n int
		if err := rows.Scan(&agent, &n); err != nil {
			rows.Close()
			return nil, err
		}
		perAgent[agent] = n
		total += n
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	var out []Delegation
	for _, d := range due {
		if d.Sent() {
			out = append(out, d)
			continue
		}
		if total >= MaxOpenPerServer || perAgent[d.AgentUserID] >= MaxOpenPerAgent {
			continue
		}
		total++
		perAgent[d.AgentUserID]++
		out = append(out, d)
	}
	return out, nil
}

// Save writes every mutable field of a delegation.
func (s *Store) Save(ctx context.Context, d Delegation) error {
	_, err := s.db.ExecContext(ctx, `UPDATE a2a_delegations SET state=?, a2a_task_id=?, a2a_context_id=?, attempts=?, last_error=?,
		transitions=?, poll_failures=?, poll_wait_ms=?, replied_through=?, next_due_at=?, closed_at=? WHERE id=?`,
		d.State, d.A2ATaskID, d.A2AContextID, d.Attempts, d.LastError, d.Transitions, d.PollFailures, d.PollWaitMs, d.RepliedThrough, d.NextDueAt,
		nullInt(d.ClosedAt), d.ID)
	return err
}

func (s *Store) list(ctx context.Context, where string, args ...any) ([]Delegation, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT id,agent_user_id,task_id,state,a2a_task_id,a2a_context_id,attempts,last_error,
		transitions,poll_failures,poll_wait_ms,replied_through,next_due_at,opened_at,closed_at FROM a2a_delegations `+where, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []Delegation
	for rows.Next() {
		var d Delegation
		var closed sql.NullInt64
		if err := rows.Scan(&d.ID, &d.AgentUserID, &d.TaskID, &d.State, &d.A2ATaskID, &d.A2AContextID, &d.Attempts, &d.LastError,
			&d.Transitions, &d.PollFailures, &d.PollWaitMs, &d.RepliedThrough, &d.NextDueAt, &d.OpenedAt, &closed); err != nil {
			return nil, err
		}
		d.ClosedAt = closed.Int64
		out = append(out, d)
	}
	return out, rows.Err()
}

func nullInt(v int64) any {
	if v == 0 {
		return nil
	}
	return v
}

func b2i(b bool) int {
	if b {
		return 1
	}
	return 0
}
