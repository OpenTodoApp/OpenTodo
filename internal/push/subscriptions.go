package push

import (
	"context"
	"database/sql"
	"encoding/base64"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store"
	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// Subscription is one device's push subscription. Endpoint and keys never leave
// the server in API responses (see Public).
type Subscription struct {
	ID             string
	UserID         string
	DeviceID       string
	Endpoint       string
	P256DH         string // base64url, uncompressed P-256 point
	Auth           string // base64url, 16 bytes
	IncludeContent bool
	// Notify holds the device's choices for assignment and status pushes
	// (assignee-notifications D2).
	Notify    Notify
	CreatedAt int64
	UpdatedAt int64
	LastOKAt  *int64
	LastError string
	Failures  int
}

// RenewAfterFailures is the number of consecutive failed sends after which the
// device is asked to re-enable notifications (design D6).
const RenewAfterFailures = 5

// A subscription is disabled, and no longer sent to, once DisableAfterFailures
// sends in a row failed and it has delivered nothing for DisableAfter (since its
// last success, or since it was registered). The time condition keeps a push
// service outage of a few minutes from disabling devices. Registering the
// device again (the app's "Re-enable") gives it a fresh start (INT-4).
const (
	DisableAfterFailures = 20
	DisableAfter         = 24 * time.Hour
)

// MaxSubscriptionsPerUser caps an account's subscriptions; registering one more
// replaces the one registered least recently (INT-4).
const MaxSubscriptionsPerUser = 20

// Disabled reports whether the scheduler skips this subscription at now.
func (s *Subscription) Disabled(now time.Time) bool {
	if s.Failures < DisableAfterFailures {
		return false
	}
	since := s.UpdatedAt
	if s.LastOKAt != nil {
		since = max(since, *s.LastOKAt)
	}
	return now.Sub(time.UnixMilli(since)) >= DisableAfter
}

// PublicSubscription is what the API returns about a subscription.
type PublicSubscription struct {
	ID             string `json:"id"`
	DeviceID       string `json:"deviceId"`
	IncludeContent bool   `json:"includeContent"`
	Notify         Notify `json:"notify"`
	CreatedAt      int64  `json:"createdAt"`
	LastOKAt       *int64 `json:"lastOkAt"`
	LastError      string `json:"lastError"`
	Failures       int    `json:"failures"`
	NeedsRenewal   bool   `json:"needsRenewal"`
}

// Public strips the endpoint and keys.
func (s *Subscription) Public() PublicSubscription {
	return PublicSubscription{ID: s.ID, DeviceID: s.DeviceID, IncludeContent: s.IncludeContent, Notify: s.Notify, CreatedAt: s.CreatedAt,
		LastOKAt: s.LastOKAt, LastError: s.LastError, Failures: s.Failures, NeedsRenewal: s.Failures >= RenewAfterFailures}
}

// SubscriptionInput is the body of POST /api/v1/push/subscriptions: the
// browser's PushSubscription.toJSON() plus the device id and the opt-in.
type SubscriptionInput struct {
	DeviceID string `json:"deviceId"`
	Endpoint string `json:"endpoint"`
	Keys     struct {
		P256DH string `json:"p256dh"`
		Auth   string `json:"auth"`
	} `json:"keys"`
	IncludeContent bool `json:"includeContent"`
	// Notify is optional: absent keeps the device's stored choices, and so
	// does a category it leaves out (a new subscription has Reminders on and
	// the others off), so a client that does not know a category changes
	// nothing about it.
	Notify *NotifyInput `json:"notify"`
}

// Push categories (push-categories D1): the event names of the delivery
// channels (channels.Events), in the same order. Every push but the test
// carries one as "category".
const (
	CategoryReminder  = "reminder"
	CategoryAssigned  = "assigned"
	CategoryMentioned = "mentioned"
	CategoryUnblocked = "unblocked"
	CategoryStatus    = "status"
	CategoryPage      = "page"
	CategoryRoutine   = "routine"
)

// Categories lists the categories in display order.
var Categories = []string{CategoryReminder, CategoryAssigned, CategoryMentioned, CategoryUnblocked, CategoryStatus, CategoryPage, CategoryRoutine}

// Notify is a device's choice of push categories: Reminders on by default,
// the others off until the user turns them on (assignee-notifications D2,
// push-categories D2).
type Notify struct {
	Reminder  bool `json:"reminder"`
	Assigned  bool `json:"assigned"`
	Mentioned bool `json:"mentioned"`
	Unblocked bool `json:"unblocked"`
	Status    bool `json:"status"`
	Page      bool `json:"page"`
	Routine   bool `json:"routine"`
}

// DefaultNotify is a new subscription's choice: Reminders only.
var DefaultNotify = Notify{Reminder: true}

// field is the choice of one category, or nil for an unknown one.
func (n *Notify) field(category string) *bool {
	switch category {
	case CategoryReminder:
		return &n.Reminder
	case CategoryAssigned:
		return &n.Assigned
	case CategoryMentioned:
		return &n.Mentioned
	case CategoryUnblocked:
		return &n.Unblocked
	case CategoryStatus:
		return &n.Status
	case CategoryPage:
		return &n.Page
	case CategoryRoutine:
		return &n.Routine
	}
	return nil
}

// Wants reports whether the device takes pushes of category.
func (n Notify) Wants(category string) bool {
	f := n.field(category)
	return f != nil && *f
}

// columns are the choices in the order of the notify_* columns.
func (n Notify) columns() []any {
	return []any{boolInt(n.Reminder), boolInt(n.Assigned), boolInt(n.Mentioned), boolInt(n.Unblocked), boolInt(n.Status), boolInt(n.Page), boolInt(n.Routine)}
}

// NotifyInput is a posted choice. Assigned and Status are as posted, absent
// meaning off, as since assignee-notifications; a category added later left
// out (nil) keeps its stored value, so an older client that posts only those
// two leaves the device's Reminders on (push-categories D2).
type NotifyInput struct {
	Reminder  *bool `json:"reminder,omitempty"`
	Assigned  bool  `json:"assigned"`
	Mentioned *bool `json:"mentioned,omitempty"`
	Unblocked *bool `json:"unblocked,omitempty"`
	Status    bool  `json:"status"`
	Page      *bool `json:"page,omitempty"`
	Routine   *bool `json:"routine,omitempty"`
}

// apply returns n with in's choices.
func (in *NotifyInput) apply(n Notify) Notify {
	if in == nil {
		return n
	}
	n.Assigned, n.Status = in.Assigned, in.Status
	for _, c := range []struct {
		to   *bool
		from *bool
	}{{&n.Reminder, in.Reminder}, {&n.Mentioned, in.Mentioned}, {&n.Unblocked, in.Unblocked}, {&n.Page, in.Page}, {&n.Routine, in.Routine}} {
		if c.from != nil {
			*c.to = *c.from
		}
	}
	return n
}

// NotifyOn is a NotifyInput turning the named categories on.
func NotifyOn(categories ...string) *NotifyInput {
	in := &NotifyInput{}
	on := true
	for _, c := range categories {
		switch c {
		case CategoryReminder:
			in.Reminder = &on
		case CategoryAssigned:
			in.Assigned = true
		case CategoryMentioned:
			in.Mentioned = &on
		case CategoryUnblocked:
			in.Unblocked = &on
		case CategoryStatus:
			in.Status = true
		case CategoryPage:
			in.Page = &on
		case CategoryRoutine:
			in.Routine = &on
		}
	}
	return in
}

// ErrInvalidSubscription wraps every validation failure of a SubscriptionInput.
var ErrInvalidSubscription = errors.New("invalid subscription")

// ErrNotFound is returned for an unknown (or foreign) subscription id.
var ErrNotFound = errors.New("subscription not found")

const maxEndpointLen = 2048

func decodeKey(s string) ([]byte, error) {
	s = strings.TrimRight(s, "=")
	if b, err := base64.RawURLEncoding.DecodeString(s); err == nil {
		return b, nil
	}
	return base64.RawStdEncoding.DecodeString(s)
}

// Validate checks the endpoint URL and the browser's encryption keys.
func (in *SubscriptionInput) Validate(allowHTTP bool) error {
	if in.DeviceID == "" || len(in.DeviceID) > 64 {
		return fmt.Errorf("%w: deviceId is required (max 64 chars)", ErrInvalidSubscription)
	}
	u, err := url.Parse(in.Endpoint)
	if in.Endpoint == "" || err != nil || u.Host == "" || len(in.Endpoint) > maxEndpointLen {
		return fmt.Errorf("%w: endpoint must be an absolute URL", ErrInvalidSubscription)
	}
	if u.Scheme != "https" && !(allowHTTP && u.Scheme == "http") {
		return fmt.Errorf("%w: endpoint must use https", ErrInvalidSubscription)
	}
	p, err := decodeKey(in.Keys.P256DH)
	if err != nil || len(p) != 65 || p[0] != 0x04 {
		return fmt.Errorf("%w: keys.p256dh must be an uncompressed P-256 public key", ErrInvalidSubscription)
	}
	a, err := decodeKey(in.Keys.Auth)
	if err != nil || len(a) != 16 {
		return fmt.Errorf("%w: keys.auth must be a 16-byte secret", ErrInvalidSubscription)
	}
	// Store the canonical unpadded base64url form.
	in.Keys.P256DH = base64.RawURLEncoding.EncodeToString(p)
	in.Keys.Auth = base64.RawURLEncoding.EncodeToString(a)
	return nil
}

const subColumns = `id,user_id,device_id,endpoint,p256dh,auth,include_content,notify_reminder,notify_assigned,notify_mentioned,
	notify_unblocked,notify_status,notify_page,notify_routine,created_at,updated_at,last_ok_at,last_error,failures`

const notifyColumns = `notify_reminder,notify_assigned,notify_mentioned,notify_unblocked,notify_status,notify_page,notify_routine`

func scanSub(sc interface{ Scan(...any) error }) (*Subscription, error) {
	var s Subscription
	var last sql.NullInt64
	var include int
	n := &s.Notify
	if err := sc.Scan(&s.ID, &s.UserID, &s.DeviceID, &s.Endpoint, &s.P256DH, &s.Auth, &include,
		&n.Reminder, &n.Assigned, &n.Mentioned, &n.Unblocked, &n.Status, &n.Page, &n.Routine,
		&s.CreatedAt, &s.UpdatedAt, &last, &s.LastError, &s.Failures); err != nil {
		return nil, err
	}
	s.IncludeContent = include != 0
	if last.Valid {
		v := last.Int64
		s.LastOKAt = &v
	}
	return &s, nil
}

// Upsert stores the device's subscription, replacing any earlier one of the
// same device (a browser that re-subscribes gets a new endpoint). sessionHash is
// the creating session's token hash ("" for API tokens). It reports whether a
// new row was created.
func (s *Service) Upsert(ctx context.Context, userID, sessionHash string, in SubscriptionInput) (*Subscription, bool, error) {
	if err := in.Validate(s.allowHTTP); err != nil {
		return nil, false, err
	}
	now := s.now().UnixMilli()
	var session any
	if sessionHash != "" {
		session = sessionHash
	}
	include := 0
	if in.IncludeContent {
		include = 1
	}
	existing, err := s.SubscriptionForDevice(ctx, userID, in.DeviceID)
	if err != nil {
		return nil, false, err
	}
	notify := DefaultNotify
	if existing != nil {
		notify = existing.Notify
	}
	notify = in.Notify.apply(notify)
	if existing == nil {
		id := ids.New()
		if err := s.insertCapped(ctx, userID, id, session, include, notify, now, in); err != nil {
			return nil, false, err
		}
		sub, err := s.subscription(ctx, userID, id)
		return sub, true, err
	}
	// Same endpoint and keys: keep the delivery history, unless the scheduler
	// had disabled it. A new endpoint is a new subscription as far as the push
	// service is concerned, so it starts clean.
	same := existing.Endpoint == in.Endpoint && existing.P256DH == in.Keys.P256DH && existing.Auth == in.Keys.Auth
	q := `UPDATE push_subscriptions SET session_hash=?, endpoint=?, p256dh=?, auth=?, include_content=?, notify_reminder=?, notify_assigned=?,
		notify_mentioned=?, notify_unblocked=?, notify_status=?, notify_page=?, notify_routine=?, updated_at=?`
	if !same || existing.Disabled(s.now()) {
		q += `, last_ok_at=NULL, last_error='', failures=0`
	}
	args := append([]any{session, in.Endpoint, in.Keys.P256DH, in.Keys.Auth, include}, notify.columns()...)
	if _, err := s.db.ExecContext(ctx, q+` WHERE id=?`, append(args, now, existing.ID)...); err != nil {
		return nil, false, fmt.Errorf("update push subscription: %w", err)
	}
	sub, err := s.subscription(ctx, userID, existing.ID)
	return sub, false, err
}

// insertCapped stores a new subscription and, in the same transaction, removes
// the account's least recently registered ones beyond MaxSubscriptionsPerUser.
func (s *Service) insertCapped(ctx context.Context, userID, id string, session any, include int, notify Notify, now int64, in SubscriptionInput) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("store push subscription: %w", err)
	}
	defer tx.Rollback()
	args := append([]any{id, userID, in.DeviceID, session, in.Endpoint, in.Keys.P256DH, in.Keys.Auth, include}, notify.columns()...)
	if _, err := tx.ExecContext(ctx, `INSERT INTO push_subscriptions(id,user_id,device_id,session_hash,endpoint,p256dh,auth,include_content,`+notifyColumns+`,created_at,updated_at)
		VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, append(args, now, now)...); err != nil {
		return fmt.Errorf("store push subscription: %w", err)
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM push_subscriptions WHERE user_id = ? AND id NOT IN
		(SELECT id FROM push_subscriptions WHERE user_id = ? ORDER BY updated_at DESC, created_at DESC LIMIT ?)`,
		userID, userID, MaxSubscriptionsPerUser); err != nil {
		return fmt.Errorf("cap push subscriptions: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("store push subscription: %w", err)
	}
	return nil
}

func (s *Service) subscription(ctx context.Context, userID, id string) (*Subscription, error) {
	sub, err := scanSub(s.db.QueryRowContext(ctx, `SELECT `+subColumns+` FROM push_subscriptions WHERE user_id=? AND id=?`, userID, id))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return sub, err
}

// SubscriptionForDevice returns the device's subscription or nil.
func (s *Service) SubscriptionForDevice(ctx context.Context, userID, deviceID string) (*Subscription, error) {
	sub, err := scanSub(s.db.QueryRowContext(ctx, `SELECT `+subColumns+` FROM push_subscriptions WHERE user_id=? AND device_id=?`, userID, deviceID))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return sub, err
}

// Delete removes one of the user's subscriptions.
func (s *Service) Delete(ctx context.Context, userID, id string) error {
	r, err := s.db.ExecContext(ctx, `DELETE FROM push_subscriptions WHERE user_id=? AND id=?`, userID, id)
	if err != nil {
		return err
	}
	if n, _ := r.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

// ListByUser returns every subscription of a user.
func (s *Service) ListByUser(ctx context.Context, userID string) ([]*Subscription, error) {
	return store.AppendRows(ctx, s.db, nil, scanSub,
		`SELECT `+subColumns+` FROM push_subscriptions WHERE user_id=? ORDER BY created_at`, userID)
}

// recordOK notes a successful send.
func (s *Service) recordOK(ctx context.Context, id string) error {
	_, err := s.db.ExecContext(ctx, `UPDATE push_subscriptions SET last_ok_at=?, last_error='', failures=0 WHERE id=?`, s.now().UnixMilli(), id)
	return err
}

// RecordFailure counts one failed send (not 404/410, which delete the row).
func (s *Service) RecordFailure(ctx context.Context, id, msg string) error {
	msg = textutil.Truncate(msg, 200)
	_, err := s.db.ExecContext(ctx, `UPDATE push_subscriptions SET failures=failures+1, last_error=? WHERE id=?`, msg, id)
	return err
}

// removeGone deletes a subscription the push service reported as gone.
func (s *Service) removeGone(ctx context.Context, id string) error {
	_, err := s.db.ExecContext(ctx, `DELETE FROM push_subscriptions WHERE id=?`, id)
	return err
}

func boolInt(b bool) int {
	if b {
		return 1
	}
	return 0
}
