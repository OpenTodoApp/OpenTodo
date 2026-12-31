package push

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"strings"
	"sync/atomic"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/outbound"
	"github.com/OpenTodoApp/opentodo/internal/pushrelay"
	"github.com/OpenTodoApp/opentodo/internal/store"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// iPhone push through the OpenTodo relay (OpenSpec change ios-push-relay,
// design D7, D8): the server's client of the relay (internal/pushrelay) and
// its registrations in apple_devices. The server keeps the relay's handle,
// the wake key it minted and the hash of the phone's due token; it never
// keeps the APNs token or the due token. Every request goes through the
// outbound client it is given, and nothing reaches the relay while the
// owner's switch is off.

// AppleRelayKey and AppleRelayURLKey are the owner's settings.
const (
	AppleRelayKey    = "push.apple_relay"
	AppleRelayURLKey = "push.apple_relay_url"
	// DefaultRelayURL is the project's relay (owner item 3 of the change
	// settles the address; nothing contacts it while the switch is off).
	DefaultRelayURL = "https://push.open-todo.app"
)

// Limits of registrations and the due route.
const (
	MaxAppleDevicesPerUser = 10
	// RenewWithin: a schedule report asks for renewal once the handle expires
	// within this.
	RenewWithin = 7 * 24 * time.Hour
	// DueBefore and DueAfter bound the reminders the due route answers.
	DueBefore = 5 * time.Minute
	DueAfter  = time.Minute
	// DueTitleRunes truncates a title the due route answers.
	DueTitleRunes = 120
	dueTokenSize  = 32
	relayTimeout  = 10 * time.Second
	maxDeviceID   = 200
	maxDueItems   = 20
	// maxDueScan bounds the candidates read before closed tasks are skipped.
	maxDueScan = 500
)

var (
	// ErrRelayOff: the owner's switch is off.
	ErrRelayOff = errors.New("relay-off")
	// ErrRelayUnreachable: the relay could not be reached or refused.
	ErrRelayUnreachable = errors.New("relay-unreachable")
	// ErrInvalidApple wraps every validation failure of a registration.
	ErrInvalidApple = errors.New("invalid registration")
	// ErrUnknownDueToken: no registration holds this due token.
	ErrUnknownDueToken = errors.New("unknown due token")
	// ErrRelayBusy: the relay answered 429; RelayBusyError says when to retry.
	ErrRelayBusy = errors.New("relay-busy")
)

// RelayBusyError is the relay's 429 with its Retry-After.
type RelayBusyError struct{ RetryAfter time.Duration }

func (e *RelayBusyError) Error() string { return "the push relay is busy" }

// Is makes errors.Is(err, ErrRelayBusy) true.
func (e *RelayBusyError) Is(target error) bool { return target == ErrRelayBusy }

// maxRetryAfter bounds a relay's Retry-After: its longest window is a day.
const maxRetryAfter = 24 * time.Hour

// retryAfter reads a Retry-After in seconds, from one second to maxRetryAfter.
func retryAfter(h http.Header) time.Duration {
	secs, _ := strconv.Atoi(h.Get("Retry-After"))
	return time.Duration(min(max(secs, 1), int(maxRetryAfter/time.Second))) * time.Second
}

// clocksDisagree reports whether the relay's clock is too far from now for it
// to accept a signature. Its 401 then says nothing about the handle.
func clocksDisagree(h http.Header, now time.Time) bool {
	at, err := http.ParseTime(h.Get("Date"))
	return err == nil && now.Sub(at).Abs() >= pushrelay.SignatureWindow-5*time.Second
}

// errRelayAddress: the owner's relay address could not be read.
var errRelayAddress = fmt.Errorf("%w: its address could not be read", ErrRelayUnreachable)

// AppleOptions configure an Apple.
type AppleOptions struct {
	// On is the owner's switch push.apple_relay.
	On func(ctx context.Context) bool
	// URL is the relay's address in use (RelayURL), "" when it cannot be read:
	// nothing is sent then, least of all to another relay.
	URL func(ctx context.Context) string
	// Client sends to the relay: the outbound client (no proxy, no redirects,
	// private targets as the owner allows). Private targets are refused when nil.
	Client *http.Client
	Now    func() time.Time
}

// Apple is the server's side of the push relay.
type Apple struct {
	db     *sql.DB
	sync   *opsync.Service
	on     func(ctx context.Context) bool
	url    func(ctx context.Context) string
	client *http.Client
	now    func() time.Time
	// wake wakes the job that sends queued wakes (SetWake).
	wake func()
	// RunLimit bounds one SendWakes (WakeRunBudget when 0).
	RunLimit time.Duration
	// pausedUntil (Unix ms) holds every wake for a moment after the relay could
	// not be reached, so a relay that hangs is not asked device by device.
	pausedUntil atomic.Int64
}

// NewApple wires the relay client.
func NewApple(db *sql.DB, syncSvc *opsync.Service, o AppleOptions) *Apple {
	a := &Apple{db: db, sync: syncSvc, on: o.On, url: o.URL, client: o.Client, now: o.Now}
	if a.on == nil {
		a.on = func(context.Context) bool { return false }
	}
	if a.url == nil {
		a.url = func(context.Context) string { return DefaultRelayURL }
	}
	if a.client == nil {
		a.client = outbound.NewClient(&outbound.Dialer{}, relayTimeout)
	}
	if a.now == nil {
		a.now = time.Now
	}
	return a
}

// On reports the owner's switch.
func (a *Apple) On(ctx context.Context) bool { return a.on(ctx) }

// RelayURL is the address in use: OPENTODO_APPLE_RELAY when set, else the
// owner's setting, else the project's relay.
func RelayURL(env, stored string) string {
	for _, v := range []string{env, stored} {
		if v = strings.TrimRight(strings.TrimSpace(v), "/"); v != "" {
			return v
		}
	}
	return DefaultRelayURL
}

// CheckRelayURL validates an address for the relay: https only.
func CheckRelayURL(raw string) error {
	u, err := outbound.ValidateURL(raw)
	if err != nil {
		return err
	}
	if u.Scheme != "https" || u.RawQuery != "" || u.Fragment != "" || u.User != nil {
		return fmt.Errorf("%w: the relay address must be an https URL without query, fragment or credentials", outbound.ErrBadURL)
	}
	return nil
}

// AppleInput is the body of POST /api/v1/push/apple.
type AppleInput struct {
	DeviceID       string `json:"deviceId"`
	Token          string `json:"token"`
	Environment    string `json:"environment"`
	DueToken       string `json:"dueToken"`
	IncludeContent bool   `json:"includeContent"`
}

// AppleDevice is one registration.
type AppleDevice struct {
	ID, UserID, DeviceID string
	Handle               string
	HandleExpiresAt      int64 // Unix ms
	WakeKey              []byte
	IncludeContent       bool
	ScheduleCursor       int64
	ScheduledUntil       int64
	Failures             int
	FailingSince         *int64 // Unix ms of the first failed wake in a row
	CreatedAt            int64
	// Queued wakes (applewake.go), Unix ms; nil or 0 for none.
	LastRefreshAt    int64
	PendingRefreshAt *int64
	LastDueAt        int64
	PendingDueAt     *int64
	DueAfter         int64
	DueHeld          int64
	RefreshHeld      int64
	DueSent          []int64
	// RelayURL is the relay that sealed the handle; Renew that it refused it.
	RelayURL string
	Renew    bool
	// Notices (applenotice.go): the kinds chosen, and the queued notice wake.
	Notify          Notify
	PendingNoticeAt *int64
	NoticeAfter     int64
	NoticeHeld      int64
	NoticeSent      []int64
}

// PublicAppleDevice is what the API answers about a registration.
type PublicAppleDevice struct {
	ID             string `json:"id"`
	DeviceID       string `json:"deviceId"`
	IncludeContent bool   `json:"includeContent"`
	Notify         Notify `json:"notify"`
	ExpiresAt      int64  `json:"expiresAt"`
	CreatedAt      int64  `json:"createdAt"`
}

// Public strips the handle and the wake key.
func (d *AppleDevice) Public() PublicAppleDevice {
	return PublicAppleDevice{ID: d.ID, DeviceID: d.DeviceID, IncludeContent: d.IncludeContent, Notify: d.Notify, ExpiresAt: d.HandleExpiresAt, CreatedAt: d.CreatedAt}
}

// DueTokenHash is the stored form of a due token.
func DueTokenHash(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func (in *AppleInput) validate() error {
	in.DeviceID = strings.TrimSpace(in.DeviceID)
	switch {
	case in.DeviceID == "" || len(in.DeviceID) > maxDeviceID:
		return fmt.Errorf("%w: deviceId is required (at most %d characters)", ErrInvalidApple, maxDeviceID)
	case len(in.Token) < pushrelay.TokenHexMin || len(in.Token) > pushrelay.TokenHexMax || len(in.Token)%2 != 0:
		return fmt.Errorf("%w: token must be the APNs device token in hex", ErrInvalidApple)
	case in.Environment != "production" && in.Environment != "development":
		return fmt.Errorf("%w: environment must be production or development", ErrInvalidApple)
	}
	if _, err := hex.DecodeString(in.Token); err != nil {
		return fmt.Errorf("%w: token must be the APNs device token in hex", ErrInvalidApple)
	}
	// Without a due token it is a renewal: the app hands the token over once, and
	// the server keeps the hash it has.
	if in.DueToken == "" {
		return nil
	}
	if b, err := base64.RawURLEncoding.DecodeString(in.DueToken); err != nil || len(b) != dueTokenSize {
		return fmt.Errorf("%w: dueToken must be base64url of %d bytes", ErrInvalidApple, dueTokenSize)
	}
	return nil
}

// relayPost sends one request to the relay and returns its status and body.
func (a *Apple) relayPost(ctx context.Context, url string, body any) (int, []byte, http.Header, error) {
	raw, err := json.Marshal(body)
	if err != nil {
		return 0, nil, nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, relayTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(raw))
	if err != nil {
		return 0, nil, nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	// No version (self-hosting "No telemetry").
	req.Header.Set("User-Agent", "OpenTodo")
	resp, err := a.client.Do(req)
	if err != nil {
		return 0, nil, nil, err
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(io.LimitReader(resp.Body, 4096))
	return resp.StatusCode, b, resp.Header, nil
}

// Register registers this device with the relay and stores the registration,
// replacing the device's earlier one and, past MaxAppleDevicesPerUser, the
// user's least recently updated one. Nothing is stored when the relay cannot
// be reached.
func (a *Apple) Register(ctx context.Context, uid, sessionHash string, in AppleInput) (*AppleDevice, error) {
	if err := in.validate(); err != nil {
		return nil, err
	}
	if !a.on(ctx) {
		return nil, ErrRelayOff
	}
	if _, err := dueHash(ctx, a.db, uid, sessionHash, in); err != nil {
		return nil, err
	}
	wakeKey, err := pushrelay.NewWakeKey()
	if err != nil {
		return nil, err
	}
	relay := a.url(ctx)
	if relay == "" {
		return nil, errRelayAddress
	}
	status, body, h, err := a.relayPost(ctx, relay+"/v1/register", map[string]string{
		"token": strings.ToLower(in.Token), "environment": in.Environment, "wakeKey": base64.RawURLEncoding.EncodeToString(wakeKey)})
	if err != nil {
		return nil, fmt.Errorf("%w: %s", ErrRelayUnreachable, outbound.RootCause(err))
	}
	var out struct {
		Handle    string `json:"handle"`
		ExpiresAt int64  `json:"expiresAt"`
	}
	if status == http.StatusTooManyRequests {
		return nil, &RelayBusyError{RetryAfter: retryAfter(h)}
	}
	if status == http.StatusBadRequest {
		return nil, fmt.Errorf("%w: the relay refused the device token", ErrInvalidApple)
	}
	if status != http.StatusOK || json.Unmarshal(body, &out) != nil || !strings.HasPrefix(out.Handle, "h1.") || len(out.Handle) > 512 {
		return nil, fmt.Errorf("%w: the relay answered %d", ErrRelayUnreachable, status)
	}
	now := a.now().UnixMilli()
	d := &AppleDevice{ID: ids.New(), UserID: uid, DeviceID: in.DeviceID, Handle: out.Handle, HandleExpiresAt: out.ExpiresAt * 1000,
		WakeKey: wakeKey, IncludeContent: in.IncludeContent, CreatedAt: now, RelayURL: relay}
	return d, a.store(ctx, d, sessionHash, in)
}

// dueHash is the hash to store: of the token handed over, or, for a renewal,
// the one this session registered the device with. ErrNotFound when there is
// none: the app then registers with a new token. Asked before the relay is, and
// again when storing, since the device may have opted out or registered anew
// meanwhile.
func dueHash(ctx context.Context, q interface {
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
}, uid, sessionHash string, in AppleInput) (string, error) {
	if in.DueToken != "" {
		return DueTokenHash(in.DueToken), nil
	}
	var h string
	err := q.QueryRowContext(ctx, `SELECT due_token_hash FROM apple_devices WHERE user_id = ? AND device_id = ? AND session_hash = ?`,
		uid, in.DeviceID, sessionHash).Scan(&h)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return h, err
}

func (a *Apple) store(ctx context.Context, d *AppleDevice, sessionHash string, in AppleInput) error {
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	hash, err := dueHash(ctx, tx, d.UserID, sessionHash, in)
	if err != nil {
		return err
	}
	// The same device registering again (a renewal) keeps its id, its schedule
	// report, its queue and what counts toward the caps, so what a wake on its
	// way brings back still finds the row.
	old, err := scanApple(tx.QueryRowContext(ctx, `SELECT `+appleColumns+appleFrom+` WHERE user_id = ? AND device_id = ?`, d.UserID, d.DeviceID))
	if errors.Is(err, sql.ErrNoRows) {
		old = &AppleDevice{}
	} else if err != nil {
		return err
	} else {
		d.ID = old.ID
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM apple_devices WHERE (user_id = ? AND device_id = ?) OR due_token_hash = ?`, d.UserID, d.DeviceID, hash); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM apple_devices WHERE id IN (SELECT id FROM apple_devices WHERE user_id = ?
		ORDER BY updated_at DESC, id DESC LIMIT -1 OFFSET ?)`, d.UserID, MaxAppleDevicesPerUser-1); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO apple_devices(id, user_id, session_hash, device_id, handle, handle_expires_at, wake_key,
		due_token_hash, include_content, created_at, updated_at, schedule_cursor, scheduled_until, last_refresh_at, pending_refresh_at, last_due_at)
		VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		d.ID, d.UserID, sessionHash, d.DeviceID, d.Handle, d.HandleExpiresAt, base64.RawURLEncoding.EncodeToString(d.WakeKey),
		hash, d.IncludeContent, d.CreatedAt, d.CreatedAt, old.ScheduleCursor, old.ScheduledUntil, old.LastRefreshAt, old.PendingRefreshAt, old.LastDueAt); err != nil {
		return fmt.Errorf("store apple device: %w", err)
	}
	sent, err := json.Marshal(append([]int64{}, old.DueSent...))
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO apple_device_wakes(registration_id, relay_url, pending_due_at, due_after, due_held, refresh_held, due_sent)
		VALUES(?,?,?,?,?,?,?)`, d.ID, d.RelayURL, old.PendingDueAt, old.DueAfter, old.DueHeld, old.RefreshHeld, string(sent)); err != nil {
		return fmt.Errorf("store apple device: %w", err)
	}
	// The kinds and what counts toward the notice caps stay with the device;
	// unfetched notices went with the old row (a renewal is rare, and they
	// are a day's at most).
	if old.ID != "" {
		d.Notify = old.Notify
		if err := storeNotices(ctx, tx, d.ID, old); err != nil {
			return err
		}
	} else {
		d.Notify = DefaultNotify
	}
	return tx.Commit()
}

// liveSession keeps a registration whose session has not expired and whose
// user is not deactivated: an expired session's row stays until the session
// is deleted, but neither its due token nor its wakes work.
const liveSession = ` AND EXISTS (SELECT 1 FROM sessions s WHERE s.token_hash = apple_devices.session_hash AND s.expires_at > ?)
  AND user_id NOT IN (SELECT user_id FROM user_status WHERE deactivated_at IS NOT NULL)`

const appleColumns = `id, user_id, device_id, handle, handle_expires_at, wake_key, include_content, schedule_cursor, scheduled_until, failures, failing_since, created_at,
  COALESCE(last_refresh_at, 0), pending_refresh_at, COALESCE(last_due_at, 0), w.pending_due_at, COALESCE(w.due_after, 0),
  COALESCE(w.due_held, 0), COALESCE(w.refresh_held, 0), COALESCE(w.due_sent, '[]'),
  COALESCE(w.relay_url, ''), COALESCE(w.renew, 0),
  COALESCE(n.notify, '{"reminder":true}'), n.pending_notice_at, COALESCE(n.notice_after, 0), COALESCE(n.notice_held, 0), COALESCE(n.notice_sent, '[]')`

// appleFrom joins what a registration waits to be sent.
const appleFrom = ` FROM apple_devices LEFT JOIN apple_device_wakes w ON w.registration_id = apple_devices.id
  LEFT JOIN apple_device_notices n ON n.registration_id = apple_devices.id`

func scanApple(row interface{ Scan(...any) error }) (*AppleDevice, error) {
	var d AppleDevice
	var key, sent, notify, noticeSent string
	if err := row.Scan(&d.ID, &d.UserID, &d.DeviceID, &d.Handle, &d.HandleExpiresAt, &key, &d.IncludeContent,
		&d.ScheduleCursor, &d.ScheduledUntil, &d.Failures, &d.FailingSince, &d.CreatedAt,
		&d.LastRefreshAt, &d.PendingRefreshAt, &d.LastDueAt, &d.PendingDueAt, &d.DueAfter, &d.DueHeld, &d.RefreshHeld, &sent, &d.RelayURL, &d.Renew,
		&notify, &d.PendingNoticeAt, &d.NoticeAfter, &d.NoticeHeld, &noticeSent); err != nil {
		return nil, err
	}
	if err := json.Unmarshal([]byte(sent), &d.DueSent); err != nil {
		return nil, fmt.Errorf("stored due wakes: %w", err)
	}
	if err := json.Unmarshal([]byte(notify), &d.Notify); err != nil {
		return nil, fmt.Errorf("stored notice kinds: %w", err)
	}
	if err := json.Unmarshal([]byte(noticeSent), &d.NoticeSent); err != nil {
		return nil, fmt.Errorf("stored notice wakes: %w", err)
	}
	var err error
	if d.WakeKey, err = base64.RawURLEncoding.DecodeString(key); err != nil {
		return nil, fmt.Errorf("stored wake key: %w", err)
	}
	return &d, nil
}

// Device returns one of the user's registrations, ErrNotFound when there is none.
func (a *Apple) Device(ctx context.Context, uid, id string) (*AppleDevice, error) {
	d, err := scanApple(a.db.QueryRowContext(ctx, `SELECT `+appleColumns+appleFrom+` WHERE id = ? AND user_id = ?`, id, uid))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return d, err
}

// DeviceForCaller returns the registration of the user's device deviceID, nil
// when none has a live session.
func (a *Apple) DeviceForCaller(ctx context.Context, uid, deviceID string) (*AppleDevice, error) {
	d, err := scanApple(a.db.QueryRowContext(ctx, `SELECT `+appleColumns+appleFrom+` WHERE user_id = ? AND device_id = ?`+liveSession, uid, deviceID, a.now().UnixMilli()))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return d, err
}

// Devices lists the user's registrations whose session is live (the ones a
// wake may go to).
func (a *Apple) Devices(ctx context.Context, uid string) ([]*AppleDevice, error) {
	return store.AppendRows(ctx, a.db, nil, scanApple,
		`SELECT `+appleColumns+appleFrom+` WHERE user_id = ?`+liveSession+` ORDER BY created_at, id`, uid, a.now().UnixMilli())
}

// ReportSchedule records that the device's local schedule reflects the op log
// up to cursor, through until (Unix ms), and says whether to renew: the handle
// expires soon, the relay refused it, or the server uses another relay now. A
// device that is up to date no longer waits for a refresh.
func (a *Apple) ReportSchedule(ctx context.Context, uid, id string, cursor, until int64) (renew bool, err error) {
	d, err := a.Device(ctx, uid, id)
	if err != nil {
		return false, err
	}
	now := a.now()
	// The end of the op log is read before the account's cursor: when it has
	// moved by the time of the update, a change may just have asked for a
	// refresh, and the queue stays.
	var end int64
	if err := a.db.QueryRowContext(ctx, `SELECT COALESCE(MAX(seq), 0) FROM ops`).Scan(&end); err != nil {
		return false, err
	}
	latest, err := a.sync.Cursor(ctx, uid)
	if err != nil {
		return false, err
	}
	if err := a.storeSchedule(ctx, id, cursor, until, cursor >= latest, end); err != nil {
		return false, err
	}
	relay := a.url(ctx)
	return d.Renew || (relay != "" && d.RelayURL != relay) || time.UnixMilli(d.HandleExpiresAt).Sub(now) <= RenewWithin, nil
}

// storeSchedule stores a report. A current one takes the refresh off the queue,
// unless the op log moved past end since the report was compared with it.
func (a *Apple) storeSchedule(ctx context.Context, id string, cursor, until int64, current bool, end int64) error {
	_, err := a.db.ExecContext(ctx, `UPDATE apple_devices SET schedule_cursor = ?, scheduled_until = ?, updated_at = ?,
		pending_refresh_at = CASE WHEN ? AND (SELECT COALESCE(MAX(seq), 0) FROM ops) = ? THEN NULL ELSE pending_refresh_at END WHERE id = ?`,
		cursor, until, a.now().UnixMilli(), current, end, id)
	return err
}

// Delete removes one of the user's registrations. The relay needs no call:
// the handle is forgotten here and expires there.
func (a *Apple) Delete(ctx context.Context, uid, id string) error {
	res, err := a.db.ExecContext(ctx, `DELETE FROM apple_devices WHERE id = ? AND user_id = ?`, id, uid)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

// DeleteByDueToken removes the registration a due token belongs to, and never
// one the same device made since with another token.
func (a *Apple) DeleteByDueToken(ctx context.Context, token string) error {
	_, err := a.db.ExecContext(ctx, `DELETE FROM apple_devices WHERE due_token_hash = ?`, DueTokenHash(token))
	return err
}

// DeviceForDueToken finds the registration a due token belongs to.
func (a *Apple) DeviceForDueToken(ctx context.Context, token string) (*AppleDevice, error) {
	if b, err := base64.RawURLEncoding.DecodeString(token); err != nil || len(b) != dueTokenSize {
		return nil, ErrUnknownDueToken
	}
	d, err := scanApple(a.db.QueryRowContext(ctx, `SELECT `+appleColumns+appleFrom+` WHERE due_token_hash = ?`+liveSession, DueTokenHash(token), a.now().UnixMilli()))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrUnknownDueToken
	}
	return d, err
}

// DueItem is one reminder the due route answers.
type DueItem struct {
	ID     string `json:"id"`
	TaskID string `json:"taskId"`
	FireAt int64  `json:"fireAt"`
	Title  string `json:"title,omitempty"`
}

// dueWindowQuery selects the user's reminders firing in a window that are not
// deleted, not location reminders and not dismissed for that firing.
const dueWindowQuery = `
SELECT f.entity_id, CAST(f.value AS REAL), COALESCE(json_extract(tid.value, '$'), '')
FROM scope_fields f
JOIN scope_fields tid ON tid.scope_id = f.scope_id AND tid.entity = 'reminder' AND tid.entity_id = f.entity_id AND tid.field = 'task_id'
WHERE f.scope_id = ? AND f.entity = 'reminder' AND f.field = 'fire_at' AND f.value <> 'null'
  AND CAST(f.value AS REAL) >= ? AND CAST(f.value AS REAL) <= ?
  AND NOT EXISTS (SELECT 1 FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id
      AND x.field = 'deleted_at' AND x.value <> 'null')
  AND NOT EXISTS (SELECT 1 FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id
      AND x.field = 'kind' AND x.value IN ('"arrive"', '"leave"'))
  AND NOT EXISTS (SELECT 1 FROM scope_fields x WHERE x.scope_id = f.scope_id AND x.entity = 'reminder' AND x.entity_id = f.entity_id
      AND x.field = 'dismissed_at' AND x.value <> 'null' AND CAST(x.value AS REAL) >= CAST(f.value AS REAL))
ORDER BY CAST(f.value AS REAL), f.entity_id LIMIT ?`

// Due answers the reminders of d's user firing from DueBefore ago to DueAfter
// ahead, on open tasks, with a plain-text title only when the device included
// titles and the account is not end-to-end encrypted.
func (a *Apple) Due(ctx context.Context, d *AppleDevice) ([]DueItem, error) {
	now := a.now()
	cands, err := store.AppendRows(ctx, a.db, nil, func(row store.Scanner) (it DueItem, err error) {
		var fire float64
		err = row.Scan(&it.ID, &fire, &it.TaskID)
		it.FireAt = int64(fire)
		return it, err
	}, dueWindowQuery, opsync.PersonalScope(d.UserID),
		float64(now.Add(-DueBefore).UnixMilli()), float64(now.Add(DueAfter).UnixMilli()), maxDueScan)
	if err != nil {
		return nil, fmt.Errorf("due reminders: %w", err)
	}
	titles := d.IncludeContent
	if titles {
		enc, err := e2ee.NewStore(a.db).Enabled(ctx, d.UserID)
		if err != nil {
			return nil, err
		}
		titles = !enc
	}
	out := []DueItem{}
	for _, it := range cands {
		t, err := a.sync.Get(ctx, d.UserID, "task", it.TaskID)
		if err != nil {
			return nil, err
		}
		if t == nil || t.Deleted() || !opsync.IsNull(t["completed_at"]) {
			continue
		}
		if title := jsonString(t["title"]); titles && !e2ee.IsCiphertext(title) {
			it.Title = PlainTitle(title)
		}
		out = append(out, it)
		if len(out) == maxDueItems {
			break
		}
	}
	return out, nil
}

var (
	mdLink    = regexp.MustCompile(`!?\[([^\]]*)\]\([^)]*\)`)
	mdHeading = regexp.MustCompile(`^#{1,6} +`)
	mdMarks   = strings.NewReplacer("**", "", "__", "", "~~", "", "`", "", "==", "")
)

// PlainTitle is a task title as plain text: links reduced to their text,
// emphasis, code and heading marks removed, one line, at most DueTitleRunes.
func PlainTitle(s string) string {
	s = mdLink.ReplaceAllString(s, "$1")
	s = mdMarks.Replace(s)
	s = strings.Join(strings.Fields(s), " ")
	s = mdHeading.ReplaceAllString(s, "")
	if utf8.RuneCountInString(s) <= DueTitleRunes {
		return s
	}
	return strings.TrimSpace(textutil.TruncateRunes(s, DueTitleRunes-1, "")) + "…"
}

// WakeResult is what the relay made of a wake.
type WakeResult int

const (
	// WakeSent: the relay accepted it.
	WakeSent WakeResult = iota
	// WakeGone: the handle is dead (Apple's 410 or expired); the row was deleted.
	WakeGone
	// WakeLimited: over a relay limit; retry after the duration returned.
	WakeLimited
	// WakeFailed: the relay could not be reached or failed.
	WakeFailed
	// WakeRenew: the relay does not know the handle, or the server uses another
	// relay than the one that sealed it: the device must register again.
	WakeRenew
	// WakeUnknownKind: the relay is older than the kind (a notice) and refused
	// it as invalid. Nothing is wrong with the device or the relay.
	WakeUnknownKind
)

// Wake sends one wake of kind (pushrelay.KindRefresh, KindDue or KindNotice) to d. It
// carries the handle, the kind, the time and the signature, and nothing else.
func (a *Apple) Wake(ctx context.Context, d *AppleDevice, kind string) (WakeResult, time.Duration, error) {
	if !a.on(ctx) {
		return WakeFailed, 0, ErrRelayOff
	}
	relay := a.url(ctx)
	if relay == "" {
		return WakeFailed, 0, errRelayAddress
	}
	if d.RelayURL != relay {
		return WakeRenew, 0, nil // one relay's handle is never shown to another
	}
	ts := a.now().Unix()
	status, _, h, err := a.relayPost(ctx, relay+"/v1/wake", map[string]any{"handle": d.Handle, "kind": kind, "ts": ts,
		"sig": pushrelay.Sign(d.WakeKey, kind, ts, d.Handle)})
	if err != nil && ctx.Err() != nil {
		// Cut short here (the run's budget, a caller that left): it says
		// nothing about the relay, so nobody else waits for it.
		return WakeFailed, 0, ctx.Err()
	}
	now := a.now().UnixMilli()
	// What the relay answered is stored also when the run ends meanwhile.
	ctx = context.WithoutCancel(ctx)
	switch {
	case err == nil && status == http.StatusAccepted:
		_, err = a.db.ExecContext(ctx, `UPDATE apple_devices SET failures = 0, failing_since = NULL WHERE id = ?`, d.ID)
		return WakeSent, 0, err
	case err == nil && status == http.StatusGone:
		_, err = a.db.ExecContext(ctx, `DELETE FROM apple_devices WHERE id = ? AND handle = ?`, d.ID, d.Handle)
		return WakeGone, 0, err
	case err == nil && status == http.StatusTooManyRequests:
		return WakeLimited, retryAfter(h), nil
	case err == nil && status == http.StatusBadRequest && kind == pushrelay.KindNotice:
		return WakeUnknownKind, 0, nil
	case err == nil && status == http.StatusUnauthorized && !clocksDisagree(h, a.now()):
		// The sealing key was removed: sending again changes nothing until the
		// device registers again.
		_, err = a.db.ExecContext(ctx, `UPDATE apple_device_wakes SET renew = 1 WHERE registration_id =
			(SELECT id FROM apple_devices WHERE id = ? AND handle = ?)`, d.ID, d.Handle)
		return WakeRenew, 0, err
	}
	if _, uerr := a.db.ExecContext(ctx, `UPDATE apple_devices SET failures = failures + 1, failing_since = COALESCE(failing_since, ?) WHERE id = ?`,
		now, d.ID); uerr != nil {
		return WakeFailed, 0, uerr
	}
	if err == nil {
		err = fmt.Errorf("%w: the relay answered %d", ErrRelayUnreachable, status)
	} else {
		a.pausedUntil.Store(a.now().Add(dueRetryPause).UnixMilli())
		err = fmt.Errorf("%w: %s", ErrRelayUnreachable, outbound.RootCause(err))
	}
	return WakeFailed, 0, err
}

// RelayHealth asks the relay for its protocol (the delivery check). The caller
// asks only while the owner's switch is on.
func (a *Apple) RelayHealth(ctx context.Context) (int, error) {
	if !a.on(ctx) {
		return 0, ErrRelayOff
	}
	relay := a.url(ctx)
	if relay == "" {
		return 0, errRelayAddress
	}
	ctx, cancel := context.WithTimeout(ctx, relayTimeout)
	defer cancel()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, relay+"/v1/health", nil)
	if err != nil {
		return 0, err
	}
	req.Header.Set("User-Agent", "OpenTodo")
	resp, err := a.client.Do(req)
	if err != nil {
		return 0, fmt.Errorf("%w: %s", ErrRelayUnreachable, outbound.RootCause(err))
	}
	defer resp.Body.Close()
	var out struct {
		Protocol int `json:"protocol"`
	}
	if resp.StatusCode != http.StatusOK || json.NewDecoder(io.LimitReader(resp.Body, 1024)).Decode(&out) != nil {
		return 0, fmt.Errorf("%w: the relay answered %d", ErrRelayUnreachable, resp.StatusCode)
	}
	return out.Protocol, nil
}
