package calsync

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store"
	"github.com/OpenTodoApp/opentodo/internal/syncscope"
)

// Store keeps connections, links and pending Google sign-ins in SQLite.
type Store struct {
	db  *sql.DB
	now func() time.Time
}

// NewStore wires a store on the server database.
func NewStore(db *sql.DB) *Store { return &Store{db: db, now: time.Now} }

// SetClock replaces the store's clock (tests).
func (s *Store) SetClock(now func() time.Time) { s.now = now }

const connColumns = `id, user_id, provider, name, server_url, username, principal_url, home_url, calendars, target_url, read_urls,
	include_date_only, sync_token, ctag, enabled, next_sync_at, backoff_seconds, last_sync_at, last_success_at, last_error,
	last_error_at, COALESCE(stopped_reason,''), last_run, created_at, updated_at,
	COALESCE((SELECT scope FROM calsync_scopes WHERE connection_id = calsync_connections.id), ''),
	(SELECT assistants FROM calsync_event_edit WHERE connection_id = calsync_connections.id),
	COALESCE((SELECT json_group_array(address) FROM calsync_account_addresses WHERE connection_id = calsync_connections.id), '[]'),
	EXISTS(SELECT 1 FROM calsync_read_only WHERE connection_id = calsync_connections.id)`

func scanConn(row interface{ Scan(...any) error }) (Connection, error) {
	var c Connection
	var cals, reads, run, scope, addrs string
	var dateOnly, enabled, readOnly int
	var lastSync, lastSuccess, lastErrAt, edits sql.NullInt64
	if err := row.Scan(&c.ID, &c.UserID, &c.Provider, &c.Name, &c.ServerURL, &c.Username, &c.PrincipalURL, &c.HomeURL, &cals, &c.TargetURL, &reads,
		&dateOnly, &c.SyncToken, &c.CTag, &enabled, &c.NextSyncAt, &c.BackoffSeconds, &lastSync, &lastSuccess, &c.LastError,
		&lastErrAt, &c.StoppedReason, &run, &c.CreatedAt, &c.UpdatedAt, &scope, &edits, &addrs, &readOnly); err != nil {
		return Connection{}, err
	}
	c.ReadOnly = readOnly == 1
	// A read-only connection never edits events, whatever a row says.
	c.EditEvents, c.AssistantEdits = edits.Valid && !c.ReadOnly, edits.Valid && edits.Int64 == 1 && !c.ReadOnly
	_ = json.Unmarshal([]byte(addrs), &c.Addresses)
	c.IncludeDateOnly, c.Enabled = dateOnly == 1, enabled == 1
	c.Scope = syncscope.Parse(scope)
	c.LastSyncAt, c.LastSuccessAt, c.LastErrorAt = nullInt(lastSync), nullInt(lastSuccess), nullInt(lastErrAt)
	_ = json.Unmarshal([]byte(cals), &c.Calendars)
	_ = json.Unmarshal([]byte(reads), &c.ReadURLs)
	if c.Calendars == nil {
		c.Calendars = []Calendar{}
	}
	if c.ReadURLs == nil {
		c.ReadURLs = []string{}
	}
	var r RunCounts
	if run != "" && run != "{}" && json.Unmarshal([]byte(run), &r) == nil {
		c.LastRun = &r
	}
	return c, nil
}

func nullInt(v sql.NullInt64) *int64 {
	if !v.Valid {
		return nil
	}
	return &v.Int64
}

func jsonText(v any) string {
	b, _ := json.Marshal(v)
	return string(b)
}

func (s *Store) many(ctx context.Context, q string, args ...any) ([]Connection, error) {
	return store.AppendRows(ctx, s.db, []Connection{}, scanConn, q, args...)
}

// List returns the user's connections in creation order.
func (s *Store) List(ctx context.Context, userID string) ([]Connection, error) {
	return s.many(ctx, `SELECT `+connColumns+` FROM calsync_connections WHERE user_id = ? ORDER BY created_at, id`, userID)
}

// Get returns one of the user's connections (ErrNotFound for anyone else's).
func (s *Store) Get(ctx context.Context, userID, id string) (*Connection, error) {
	c, err := scanConn(s.db.QueryRowContext(ctx, `SELECT `+connColumns+` FROM calsync_connections WHERE id = ? AND user_id = ?`, id, userID))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// ByID loads a connection for the worker.
func (s *Store) ByID(ctx context.Context, id string) (*Connection, error) {
	c, err := scanConn(s.db.QueryRowContext(ctx, `SELECT `+connColumns+` FROM calsync_connections WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &c, nil
}

// IDs returns the ids of every connection (the secrets sweep).
func (s *Store) IDs(ctx context.Context) (map[string]bool, error) {
	return store.StringSet(ctx, s.db, `SELECT id FROM calsync_connections`)
}

// Create stores a new connection from discovery, without a target calendar
// (ErrLimit beyond MaxConnections).
func (s *Store) Create(ctx context.Context, c *Connection) (*Connection, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	var n int
	if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM calsync_connections WHERE user_id = ?`, c.UserID).Scan(&n); err != nil {
		return nil, err
	}
	if n >= MaxConnections {
		return nil, ErrLimit
	}
	if c.ID == "" {
		c.ID = ids.New()
	}
	now := s.now().UnixMilli()
	if _, err := tx.ExecContext(ctx, `INSERT INTO calsync_connections(id,user_id,provider,name,server_url,username,principal_url,home_url,calendars,
		enabled,next_sync_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,1,?,?,?)`,
		c.ID, c.UserID, c.Provider, c.Name, c.ServerURL, c.Username, c.PrincipalURL, c.HomeURL, jsonText(nonNilCals(c.Calendars)), now, now, now); err != nil {
		return nil, err
	}
	if err := saveAddresses(ctx, tx, c.ID, c.Addresses); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return s.ByID(ctx, c.ID)
}

func nonNilCals(l []Calendar) []Calendar {
	if l == nil {
		return []Calendar{}
	}
	return l
}

// SaveDiscovery records a new discovery: the principal, home and calendars. A
// target or read calendar that is gone is dropped (the target then has to be
// chosen again).
func (s *Store) SaveDiscovery(ctx context.Context, c *Connection, d *Discovery) error {
	principal, home, cals := d.Principal, d.Home, d.Calendars
	if err := s.SetAddresses(ctx, c.ID, d.Addresses); err != nil {
		return err
	}
	known := map[string]bool{}
	for _, cal := range cals {
		known[cal.URL] = true
	}
	target := c.TargetURL
	if target != "" && !known[target] {
		target = ""
	}
	reads := []string{}
	for _, u := range c.ReadURLs {
		if known[u] {
			reads = append(reads, u)
		}
	}
	_, err := s.db.ExecContext(ctx, `UPDATE calsync_connections SET principal_url = ?, home_url = ?, calendars = ?, target_url = ?, read_urls = ?,
		updated_at = ? WHERE id = ?`, principal, home, jsonText(nonNilCals(cals)), target, jsonText(reads), s.now().UnixMilli(), c.ID)
	return err
}

// Patch is a partial update of a connection.
type Patch struct {
	Name            *string
	TargetURL       *string
	ReadURLs        *[]string
	IncludeDateOnly *bool
	Enabled         *bool
	// Scope is a normalized scope (syncscope.Normalize).
	Scope *syncscope.Scope
	// EditEvents and AssistantEdits are the event edit options
	// (calendar-event-edits D12); turning EditEvents off turns both off.
	EditEvents     *bool
	AssistantEdits *bool
	// ReadOnly true writes tasks into no calendar (calsync-read-only): it
	// clears the target like a new target would, and turns event edits off. A
	// new TargetURL ends it.
	ReadOnly *bool
}

// Update applies a patch. A new scope makes the connection due now; a new target forgets the old calendar's links, sync
// token and CTag and clears a calendar_missing stop; any calendar choice makes
// the connection due now; enabling clears a stop that is not about
// credentials.
func (s *Store) Update(ctx context.Context, userID, id string, p Patch) (*Connection, error) {
	cur, err := s.Get(ctx, userID, id)
	if err != nil {
		return nil, err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	now := s.now().UnixMilli()
	set := []string{"updated_at = ?"}
	args := []any{now}
	due := false
	if p.Name != nil {
		set, args = append(set, "name = ?"), append(args, *p.Name)
	}
	readOnly := p.ReadOnly != nil && *p.ReadOnly
	if readOnly {
		// Write into no calendar: forget the target as a new target would.
		empty := ""
		p.TargetURL = &empty
	}
	if p.TargetURL != nil && *p.TargetURL != cur.TargetURL {
		set = append(set, "target_url = ?", "sync_token = ''", "ctag = ''")
		args = append(args, *p.TargetURL)
		if cur.StoppedReason == ReasonCalendarMissing || cur.StoppedReason == ReasonCalendarReadOnly || cur.StoppedReason == ReasonWriteRefused {
			set = append(set, "stopped_reason = NULL")
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM calsync_links WHERE connection_id = ?`, id); err != nil {
			return nil, err
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM calsync_cursors WHERE connection_id = ?`, id); err != nil {
			return nil, err
		}
		due = true
	}
	if readOnly && !cur.ReadOnly {
		for _, q := range []string{`INSERT OR IGNORE INTO calsync_read_only(connection_id) VALUES(?)`,
			`DELETE FROM calsync_event_edit WHERE connection_id = ?`, `DELETE FROM calsync_project_targets WHERE connection_id = ?`,
			`DELETE FROM calsync_target_state WHERE connection_id = ?`} {
			if _, err := tx.ExecContext(ctx, q, id); err != nil {
				return nil, err
			}
		}
		due = true
	}
	if !readOnly && cur.ReadOnly && (p.ReadOnly != nil || (p.TargetURL != nil && *p.TargetURL != "")) {
		if _, err := tx.ExecContext(ctx, `DELETE FROM calsync_read_only WHERE connection_id = ?`, id); err != nil {
			return nil, err
		}
		due = true
	}
	if p.ReadURLs != nil {
		set, args = append(set, "read_urls = ?"), append(args, jsonText(*p.ReadURLs))
		due = true
	}
	if p.IncludeDateOnly != nil {
		set, args = append(set, "include_date_only = ?"), append(args, *p.IncludeDateOnly)
		due = true
	}
	if p.Scope != nil {
		// The next cycle removes the events of tasks that left the scope.
		if err := saveScope(ctx, tx, id, *p.Scope); err != nil {
			return nil, err
		}
		due = true
	}
	if p.Enabled != nil {
		set, args = append(set, "enabled = ?"), append(args, *p.Enabled)
		if *p.Enabled && !cur.Enabled {
			due = true
			if cur.StoppedReason != "" && cur.StoppedReason != ReasonUnauthorized && cur.StoppedReason != ReasonSecretMissing &&
				cur.StoppedReason != ReasonMicrosoftClient {
				set = append(set, "stopped_reason = NULL")
			}
		}
	}
	if !readOnly {
		if err := saveEditOptions(ctx, tx, id, cur, p); err != nil {
			return nil, err
		}
	}
	if due {
		set = append(set, "next_sync_at = ?", "backoff_seconds = 0")
		args = append(args, now)
	}
	args = append(args, id, userID)
	if _, err := tx.ExecContext(ctx, `UPDATE calsync_connections SET `+strings.Join(set, ", ")+` WHERE id = ? AND user_id = ?`, args...); err != nil {
		return nil, err
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return s.Get(ctx, userID, id)
}

// saveScope stores a connection's scope; the whole account is no row.
func saveScope(ctx context.Context, tx *sql.Tx, id string, scope syncscope.Scope) error {
	if scope.IsAll() {
		_, err := tx.ExecContext(ctx, `DELETE FROM calsync_scopes WHERE connection_id = ?`, id)
		return err
	}
	_, err := tx.ExecContext(ctx, `INSERT INTO calsync_scopes(connection_id, scope) VALUES(?,?)
		ON CONFLICT(connection_id) DO UPDATE SET scope = excluded.scope`, id, scope.Text())
	return err
}

// Resume clears a stop and the backoff and makes the connection due now (a new
// password, a Google reconnect, Sync now).
func (s *Store) Resume(ctx context.Context, id string) error {
	now := s.now().UnixMilli()
	_, err := s.db.ExecContext(ctx, `UPDATE calsync_connections SET stopped_reason = NULL, backoff_seconds = 0, next_sync_at = ?, updated_at = ? WHERE id = ?`, now, now, id)
	return err
}

// Delete removes a connection, its links and its managed subscriptions.
func (s *Store) Delete(ctx context.Context, userID, id string) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.ExecContext(ctx, `DELETE FROM calendar_subscriptions WHERE id IN (SELECT subscription_id FROM calsync_calendars WHERE connection_id = ?)`, id); err != nil {
		return err
	}
	res, err := tx.ExecContext(ctx, `DELETE FROM calsync_connections WHERE id = ? AND user_id = ?`, id, userID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return tx.Commit()
}

// syncable is the condition of a connection that cycles run for.
// syncable: on, not stopped, with a target, of an active account (a
// deactivated account's connection waits until it is reactivated).
const syncable = `enabled = 1 AND stopped_reason IS NULL
	AND (target_url != '' OR id IN (SELECT connection_id FROM calsync_read_only))
	AND user_id NOT IN (SELECT user_id FROM user_status WHERE deactivated_at IS NOT NULL)`

// Due lists the connections to sync now.
func (s *Store) Due(ctx context.Context, limit int) ([]Connection, error) {
	return s.many(ctx, `SELECT `+connColumns+` FROM calsync_connections WHERE `+syncable+` AND next_sync_at <= ? ORDER BY next_sync_at LIMIT ?`, s.now().UnixMilli(), limit)
}

// NextDue is the earliest time a connection is due; ok is false when none is
// (a host's "next due" index).
func (s *Store) NextDue(ctx context.Context) (time.Time, bool, error) {
	var at sql.NullInt64
	if err := s.db.QueryRowContext(ctx, `SELECT MIN(next_sync_at) FROM calsync_connections WHERE `+syncable).Scan(&at); err != nil || !at.Valid {
		return time.Time{}, false, err
	}
	return time.UnixMilli(at.Int64), true, nil
}

// AnySyncable reports whether any connection on the server is synced (the
// observer does nothing while none is).
func (s *Store) AnySyncable(ctx context.Context) (bool, error) {
	var n int
	err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM (SELECT 1 FROM calsync_connections WHERE `+syncable+` LIMIT 1)`).Scan(&n)
	return n > 0, err
}

// DueSoon makes the syncable connections of users due at at, unless they
// already are sooner (the debounced trigger, design D9).
func (s *Store) DueSoon(ctx context.Context, userIDs []string, at time.Time) error {
	if len(userIDs) == 0 {
		return nil
	}
	args := []any{at.UnixMilli()}
	for _, u := range userIDs {
		args = append(args, u)
	}
	args = append(args, at.UnixMilli())
	_, err := s.db.ExecContext(ctx, `UPDATE calsync_connections SET next_sync_at = ? WHERE user_id IN (?`+strings.Repeat(",?", len(userIDs)-1)+`)
		AND `+syncable+` AND next_sync_at > ?`, args...)
	return err
}

// Success records a cycle that completed: the target's sync token and CTag,
// the counts, and the next cycle (sooner when it was partial).
func (s *Store) Success(ctx context.Context, id, syncToken, ctag string, counts RunCounts) error {
	now := s.now()
	next := now.Add(SyncInterval)
	if counts.Partial {
		next = now.Add(Debounce)
	}
	_, err := s.db.ExecContext(ctx, `UPDATE calsync_connections SET sync_token = ?, ctag = ?, last_run = ?, last_sync_at = ?, last_success_at = ?,
		last_error = '', last_error_at = NULL, backoff_seconds = 0, next_sync_at = ?, updated_at = ? WHERE id = ?`,
		syncToken, ctag, jsonText(counts), now.UnixMilli(), now.UnixMilli(), next.UnixMilli(), now.UnixMilli(), id)
	return err
}

// Failure records a failed cycle: the wait doubles from BackoffStart up to
// BackoffMax (or follows the server's Retry-After), and a stopping reason stops
// the connection. The partial counts are kept.
func (s *Store) Failure(ctx context.Context, c *Connection, reason string, until time.Time, counts RunCounts) error {
	now := s.now()
	wait := BackoffStart
	if c.BackoffSeconds > 0 {
		wait = min(time.Duration(c.BackoffSeconds)*time.Second*2, BackoffMax)
	}
	next := now.Add(wait)
	if until.After(next) {
		next = until
	}
	var stopped any
	if Stops(reason) {
		stopped = reason
	}
	_, err := s.db.ExecContext(ctx, `UPDATE calsync_connections SET last_error = ?, last_error_at = ?, last_sync_at = ?, backoff_seconds = ?,
		next_sync_at = ?, stopped_reason = COALESCE(?, stopped_reason), last_run = ?, updated_at = ? WHERE id = ?`,
		reason, now.UnixMilli(), now.UnixMilli(), int64(wait/time.Second), next.UnixMilli(), stopped, jsonText(counts), now.UnixMilli(), c.ID)
	return err
}

// ---- links (design D6) ----

// Link is the event a connection wrote for a task.
type Link struct {
	TaskID   string
	Href     string
	ETag     string
	Snapshot Snapshot
	// Body is the hash of what the event shows beyond the snapshot (its notes
	// and link, BodyHash) when OpenTodo last wrote it: a change of the notes
	// rewrites the event, while the pull still compares the snapshot only
	// (GitHub issue 1231). "" for links written before it, rewritten once.
	Body string
	// Calendar is the calendar the event is in when it is not the connection's
	// target (calsync-project-calendars); "" is the target.
	Calendar string
}

// storedLink is a link's snapshot column: the snapshot with the body hash.
type storedLink struct {
	Snapshot
	Body     string `json:"body,omitempty"`
	Calendar string `json:"cal,omitempty"`
}

// Links returns a connection's links by task id.
func (s *Store) Links(ctx context.Context, connID string) (map[string]*Link, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT task_id, href, etag, snapshot FROM calsync_links WHERE connection_id = ?`, connID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]*Link{}
	for rows.Next() {
		var l Link
		var snap string
		if err := rows.Scan(&l.TaskID, &l.Href, &l.ETag, &snap); err != nil {
			return nil, err
		}
		var st storedLink
		_ = json.Unmarshal([]byte(snap), &st)
		l.Snapshot, l.Body, l.Calendar = st.Snapshot, st.Body, st.Calendar
		out[l.TaskID] = &l
	}
	return out, rows.Err()
}

// LinkCounts returns the number of events each of the user's connections wrote.
func (s *Store) LinkCounts(ctx context.Context, userID string) (map[string]int, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT l.connection_id, COUNT(*) FROM calsync_links l JOIN calsync_connections c ON c.id = l.connection_id
		WHERE c.user_id = ? GROUP BY l.connection_id`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := map[string]int{}
	for rows.Next() {
		var id string
		var n int
		if err := rows.Scan(&id, &n); err != nil {
			return nil, err
		}
		out[id] = n
	}
	return out, rows.Err()
}

// SaveLink stores or replaces a link.
func (s *Store) SaveLink(ctx context.Context, connID string, l *Link) error {
	_, err := s.db.ExecContext(ctx, `INSERT INTO calsync_links(connection_id, task_id, href, etag, snapshot, synced_at) VALUES(?,?,?,?,?,?)
		ON CONFLICT(connection_id, task_id) DO UPDATE SET href = excluded.href, etag = excluded.etag, snapshot = excluded.snapshot, synced_at = excluded.synced_at`,
		connID, l.TaskID, l.Href, l.ETag, jsonText(storedLink{l.Snapshot, l.Body, l.Calendar}), s.now().UnixMilli())
	return err
}

// DeleteLink forgets a link.
func (s *Store) DeleteLink(ctx context.Context, connID, taskID string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM calsync_links WHERE connection_id = ? AND task_id = ?`, connID, taskID)
	return err
}

// ---- pending Google sign-ins (design D13) ----

// OAuthState is a pending Google sign-in.
type OAuthState struct {
	UserID       string
	Verifier     string
	ConnectionID string
	RedirectURI  string
}

// PutState stores a pending sign-in under the hash of its state for ttl, and
// drops expired ones.
func (s *Store) PutState(ctx context.Context, stateHash string, st OAuthState, ttl time.Duration) error {
	now := s.now()
	if _, err := s.db.ExecContext(ctx, `DELETE FROM calsync_oauth WHERE expires_at < ?`, now.UnixMilli()); err != nil {
		return err
	}
	_, err := s.db.ExecContext(ctx, `INSERT INTO calsync_oauth(state_hash, user_id, verifier, connection_id, redirect_uri, expires_at) VALUES(?,?,?,?,?,?)`,
		stateHash, st.UserID, st.Verifier, st.ConnectionID, st.RedirectURI, now.Add(ttl).UnixMilli())
	return err
}

// TakeState removes and returns a pending sign-in that has not expired (single use).
func (s *Store) TakeState(ctx context.Context, stateHash string) (*OAuthState, error) {
	var st OAuthState
	var exp int64
	err := s.db.QueryRowContext(ctx, `DELETE FROM calsync_oauth WHERE state_hash = ? RETURNING user_id, verifier, connection_id, redirect_uri, expires_at`, stateHash).
		Scan(&st.UserID, &st.Verifier, &st.ConnectionID, &st.RedirectURI, &exp)
	if errors.Is(err, sql.ErrNoRows) || (err == nil && exp < s.now().UnixMilli()) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &st, nil
}
