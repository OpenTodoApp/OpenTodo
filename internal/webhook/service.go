package webhook

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math/rand/v2"
	"net/http"
	"slices"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/importer"
	"github.com/OpenTodoApp/opentodo/internal/store"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Limits from the design (D5).
const (
	MaxWebhooksPerUser = 20
	maxProjectIDLen    = opsync.MaxIDLen
)

// Setting key for the owner's private-network policy in the shared settings table.
const settingAllowPrivate = "webhooks_allow_private"

// DisabledTooManyFailures is the disabled_reason set by the auto-disable rule.
const DisabledTooManyFailures = "too_many_failures"

var (
	ErrNotFound = errors.New("not found")
	ErrInvalid  = errors.New("invalid input")
	ErrLimit    = errors.New("webhook limit reached")
)

// Webhook is the API view of one endpoint. Secret is filled only in the
// response to creation; reads never carry it.
type Webhook struct {
	ID                  string   `json:"id"`
	URL                 string   `json:"url"`
	Events              []string `json:"events"`
	ProjectID           *string  `json:"projectId"`
	Enabled             bool     `json:"enabled"`
	DisabledReason      *string  `json:"disabledReason"`
	ConsecutiveFailures int      `json:"consecutiveFailures"`
	CreatedAt           int64    `json:"createdAt"`
	UpdatedAt           int64    `json:"updatedAt"`
	Secret              string   `json:"secret,omitempty"`

	secret string
}

// Delivery is one row of the delivery log (and of the queue).
type Delivery struct {
	ID              string  `json:"id"`
	WebhookID       string  `json:"webhookId"`
	Event           string  `json:"event"`
	Status          string  `json:"status"` // pending, retry, delivered, failed
	Attempts        int     `json:"attempts"`
	NextAttemptAt   *int64  `json:"nextAttemptAt"`
	StatusCode      *int    `json:"statusCode"`
	Error           *string `json:"error"`
	ResponseExcerpt *string `json:"responseExcerpt"`
	DurationMs      *int64  `json:"durationMs"`
	CreatedAt       int64   `json:"createdAt"`
	DeliveredAt     *int64  `json:"deliveredAt"`
}

// Patch carries create and update input. *Set flags distinguish "absent" from
// "set to null/empty" for the nullable project filter and the event list.
type Patch struct {
	URL          *string
	Events       []string
	EventsSet    bool
	ProjectID    *string
	ProjectIDSet bool
	Enabled      *bool
}

// Options configures a Service. Zero values pick production defaults; tests
// inject a clock, a jitter source and an HTTP client.
type Options struct {
	Version string
	Log     *slog.Logger
	Now     func() time.Time
	Rand    func() float64 // in [0,1); 0.5 means no jitter
	Client  *http.Client   // defaults to NewClient with the owner policy
	// Resolver is used for the creation-time target check and by the default client.
	Resolver Resolver
}

// Service owns webhook configuration and the delivery queue; the tenant's
// "webhooks" job (internal/jobs) sends what is due.
type Service struct {
	db      *sql.DB
	sync    *opsync.Service
	log     *slog.Logger
	version string
	now     func() time.Time
	rand    func() float64
	client  *http.Client
	dialer  *Dialer
	wake    func()
}

// New wires a Service. Install it with syncSvc.SetObserver(svc.Observe); the
// tenant's jobs send the queue (ProcessDue) and are woken through SetWake.
func New(db *sql.DB, syncSvc *opsync.Service, o Options) *Service {
	s := &Service{db: db, sync: syncSvc, log: o.Log, version: o.Version, now: o.Now, rand: o.Rand, client: o.Client}
	if s.log == nil {
		s.log = slog.Default()
	}
	if s.version == "" {
		s.version = "dev"
	}
	if s.now == nil {
		s.now = time.Now
	}
	if s.rand == nil {
		s.rand = rand.Float64
	}
	s.dialer = &Dialer{Resolver: o.Resolver, AllowPrivate: s.AllowPrivate}
	if s.client == nil {
		s.client = NewClient(s.dialer)
	} else if s.dialer.Resolver == nil {
		s.dialer.Resolver = defaultResolver()
	}
	return s
}

func (s *Service) nowMs() int64 { return s.now().UnixMilli() }

// ---- owner policy ----

// Client is the delivery client: no proxy, no redirects, and private targets
// refused unless the owner allowed them, as CheckTarget decides (caldav-push
// sends through it so that registration and sending agree).
func (s *Service) Client() *http.Client { return s.client }

// AllowPrivate reports whether the owner allowed private network targets.
func (s *Service) AllowPrivate(ctx context.Context) bool {
	var v sql.NullString
	err := s.db.QueryRowContext(ctx, `SELECT value FROM settings WHERE key = ?`, settingAllowPrivate).Scan(&v)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		s.log.Error("webhooks: read policy", "err", err)
	}
	return v.Valid && v.String == "true"
}

// SetAllowPrivate stores the owner's policy.
func (s *Service) SetAllowPrivate(ctx context.Context, allow bool) error {
	return s.SetAllowPrivateAs(ctx, "", allow, nil)
}

// SetAllowPrivateAs stores the owner's policy on behalf of actorID and, when it
// changes, records a settings.changed audit event in the same transaction
// (OpenSpec `audit-log`). rec may be nil (no audit). The event carries only the
// setting name and the old and new booleans.
func (s *Service) SetAllowPrivateAs(ctx context.Context, actorID string, allow bool, rec *audit.Recorder) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var old sql.NullString
	if err := tx.QueryRowContext(ctx, `SELECT value FROM settings WHERE key = ?`, settingAllowPrivate).Scan(&old); err != nil && !errors.Is(err, sql.ErrNoRows) {
		return fmt.Errorf("read webhook policy: %w", err)
	}
	before := old.Valid && old.String == "true"
	if _, err := tx.ExecContext(ctx, `INSERT INTO settings(key,value,updated_at) VALUES(?,?,?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
		settingAllowPrivate, fmt.Sprint(allow), s.nowMs()); err != nil {
		return fmt.Errorf("store webhook policy: %w", err)
	}
	if before != allow {
		if err := rec.RecordTx(ctx, tx, audit.SettingsChanged(actorID, settingAllowPrivate, fmt.Sprint(before), fmt.Sprint(allow))); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// SeedAllowPrivate applies the optional OPENTODO_WEBHOOKS_ALLOW_PRIVATE preset the
// first time only: once the key exists, the value set in Settings wins.
func (s *Service) SeedAllowPrivate(ctx context.Context, preset *bool) error {
	if preset == nil {
		return nil
	}
	_, err := s.db.ExecContext(ctx, `INSERT OR IGNORE INTO settings(key,value,updated_at) VALUES(?,?,?)`,
		settingAllowPrivate, fmt.Sprint(*preset), s.nowMs())
	if err != nil {
		return fmt.Errorf("seed webhook policy: %w", err)
	}
	return nil
}

// ---- configuration CRUD ----

const webhookCols = `id, url, secret, events, project_id, enabled, disabled_reason, consecutive_failures, created_at, updated_at`

func scanWebhook(sc interface{ Scan(...any) error }) (Webhook, error) {
	var w Webhook
	var events string
	var project, reason sql.NullString
	var enabled int
	if err := sc.Scan(&w.ID, &w.URL, &w.secret, &events, &project, &enabled, &reason, &w.ConsecutiveFailures, &w.CreatedAt, &w.UpdatedAt); err != nil {
		return Webhook{}, err
	}
	if err := json.Unmarshal([]byte(events), &w.Events); err != nil {
		return Webhook{}, fmt.Errorf("decode webhook events: %w", err)
	}
	if project.Valid {
		w.ProjectID = &project.String
	}
	if reason.Valid {
		w.DisabledReason = &reason.String
	}
	w.Enabled = enabled == 1
	return w, nil
}

// List returns the user's webhooks, oldest first.
func (s *Service) List(ctx context.Context, userID string) ([]Webhook, error) {
	return store.AppendRows(ctx, s.db, []Webhook{}, scanWebhook, `SELECT `+webhookCols+` FROM webhooks WHERE user_id = ? ORDER BY created_at, id`, userID)
}

// Get returns one of the user's webhooks or ErrNotFound (also for other users' ids).
func (s *Service) Get(ctx context.Context, userID, id string) (*Webhook, error) {
	w, err := scanWebhook(s.db.QueryRowContext(ctx, `SELECT `+webhookCols+` FROM webhooks WHERE id = ? AND user_id = ?`, id, userID))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &w, nil
}

// CheckTarget validates a URL and, unless private targets are allowed, refuses
// hosts that resolve only to denied addresses. A host that does not resolve
// right now is accepted; every delivery checks again anyway.
func (s *Service) CheckTarget(ctx context.Context, raw string) error {
	u, err := ValidateURL(raw)
	if err != nil {
		return err
	}
	_, err = s.dialer.Allowed(ctx, u.Hostname())
	if errors.Is(err, ErrPrivateTarget) {
		return ErrPrivateTarget
	}
	return nil
}

func normalizeEvents(in []string) ([]string, error) {
	if len(in) == 0 {
		return nil, fmt.Errorf("%w: events: choose at least one event", ErrInvalid)
	}
	out := make([]string, 0, len(in))
	for _, e := range in {
		if !KnownEvent(e) {
			return nil, fmt.Errorf("%w: events: unknown event %q", ErrInvalid, e)
		}
		if !slices.Contains(out, e) {
			out = append(out, e)
		}
	}
	// Keep the canonical order so reads are stable.
	slices.SortFunc(out, func(a, b string) int { return slices.Index(Events, a) - slices.Index(Events, b) })
	return out, nil
}

func normalizeProject(p *string) (*string, error) {
	if p == nil || strings.TrimSpace(*p) == "" {
		return nil, nil
	}
	v := strings.TrimSpace(*p)
	if len(v) > maxProjectIDLen {
		return nil, fmt.Errorf("%w: projectId: too long", ErrInvalid)
	}
	return &v, nil
}

// Create stores a new webhook with a fresh secret and returns it, secret included.
func (s *Service) Create(ctx context.Context, userID string, in Patch) (*Webhook, error) {
	if in.URL == nil {
		return nil, fmt.Errorf("%w: url: required", ErrInvalid)
	}
	url := strings.TrimSpace(*in.URL)
	if _, err := ValidateURL(url); err != nil {
		return nil, fmt.Errorf("%w: url: %s", ErrInvalid, strings.TrimPrefix(err.Error(), ErrBadURL.Error()+": "))
	}
	events, err := normalizeEvents(in.Events)
	if err != nil {
		return nil, err
	}
	project, err := normalizeProject(in.ProjectID)
	if err != nil {
		return nil, err
	}
	if err := s.CheckTarget(ctx, url); err != nil {
		return nil, err
	}
	var n int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM webhooks WHERE user_id = ?`, userID).Scan(&n); err != nil {
		return nil, err
	}
	if n >= MaxWebhooksPerUser {
		return nil, ErrLimit
	}
	enabled := in.Enabled == nil || *in.Enabled
	now := s.nowMs()
	w := &Webhook{ID: ids.New(), URL: url, Events: events, ProjectID: project, Enabled: enabled, CreatedAt: now, UpdatedAt: now, secret: NewSecret()}
	ev, _ := json.Marshal(events)
	_, err = s.db.ExecContext(ctx, `INSERT INTO webhooks(id,user_id,url,secret,events,project_id,enabled,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)`,
		w.ID, userID, w.URL, w.secret, string(ev), project, enabled, now, now)
	if err != nil {
		return nil, fmt.Errorf("insert webhook: %w", err)
	}
	w.Secret = w.secret
	return w, nil
}

// Update applies a partial change. Enabling a webhook clears the disabled
// reason and the consecutive-failure counter.
func (s *Service) Update(ctx context.Context, userID, id string, in Patch) (*Webhook, error) {
	w, err := s.Get(ctx, userID, id)
	if err != nil {
		return nil, err
	}
	if in.URL != nil {
		url := strings.TrimSpace(*in.URL)
		if _, err := ValidateURL(url); err != nil {
			return nil, fmt.Errorf("%w: url: %s", ErrInvalid, strings.TrimPrefix(err.Error(), ErrBadURL.Error()+": "))
		}
		if err := s.CheckTarget(ctx, url); err != nil {
			return nil, err
		}
		w.URL = url
	}
	if in.EventsSet {
		if w.Events, err = normalizeEvents(in.Events); err != nil {
			return nil, err
		}
	}
	if in.ProjectIDSet {
		if w.ProjectID, err = normalizeProject(in.ProjectID); err != nil {
			return nil, err
		}
	}
	if in.Enabled != nil {
		if *in.Enabled && !w.Enabled {
			w.DisabledReason = nil
			w.ConsecutiveFailures = 0
		}
		w.Enabled = *in.Enabled
	}
	turnedOn := w.Enabled && in.Enabled != nil
	w.UpdatedAt = s.nowMs()
	ev, _ := json.Marshal(w.Events)
	_, err = s.db.ExecContext(ctx, `UPDATE webhooks SET url=?, events=?, project_id=?, enabled=?, disabled_reason=?, consecutive_failures=?, updated_at=?
		WHERE id = ? AND user_id = ?`, w.URL, string(ev), w.ProjectID, w.Enabled, w.DisabledReason, w.ConsecutiveFailures, w.UpdatedAt, id, userID)
	if err != nil {
		return nil, fmt.Errorf("update webhook: %w", err)
	}
	if turnedOn {
		s.Wake() // deliveries held while it was off are due now
	}
	return w, nil
}

// Delete removes a webhook and, by cascade, its delivery log and queue.
func (s *Service) Delete(ctx context.Context, userID, id string) error {
	r, err := s.db.ExecContext(ctx, `DELETE FROM webhooks WHERE id = ? AND user_id = ?`, id, userID)
	if err != nil {
		return err
	}
	if n, _ := r.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

// ---- delivery log ----

const deliveryCols = `id, webhook_id, event, status, attempts, next_attempt_at, last_status_code, last_error, response_excerpt, duration_ms, created_at, delivered_at`

func scanDelivery(sc interface{ Scan(...any) error }) (Delivery, error) {
	var d Delivery
	var next, dur, delivered sql.NullInt64
	var code sql.NullInt64
	var errStr, excerpt sql.NullString
	if err := sc.Scan(&d.ID, &d.WebhookID, &d.Event, &d.Status, &d.Attempts, &next, &code, &errStr, &excerpt, &dur, &d.CreatedAt, &delivered); err != nil {
		return Delivery{}, err
	}
	if next.Valid {
		d.NextAttemptAt = &next.Int64
	}
	if code.Valid {
		c := int(code.Int64)
		d.StatusCode = &c
	}
	if errStr.Valid {
		d.Error = &errStr.String
	}
	if excerpt.Valid {
		d.ResponseExcerpt = &excerpt.String
	}
	if dur.Valid {
		d.DurationMs = &dur.Int64
	}
	if delivered.Valid {
		d.DeliveredAt = &delivered.Int64
	}
	return d, nil
}

// LogLimit is how many deliveries the log shows and keeps per webhook.
const LogLimit = 100

// Deliveries returns the newest LogLimit deliveries of one of the user's webhooks.
func (s *Service) Deliveries(ctx context.Context, userID, webhookID string) ([]Delivery, error) {
	if _, err := s.Get(ctx, userID, webhookID); err != nil {
		return nil, err
	}
	return store.AppendRows(ctx, s.db, []Delivery{}, scanDelivery, `SELECT `+deliveryCols+` FROM webhook_deliveries WHERE webhook_id = ?
		ORDER BY created_at DESC, rowid DESC LIMIT ?`, webhookID, LogLimit)
}

func (s *Service) delivery(ctx context.Context, id string) (*Delivery, error) {
	d, err := scanDelivery(s.db.QueryRowContext(ctx, `SELECT `+deliveryCols+` FROM webhook_deliveries WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	return &d, nil
}

// Redeliver queues the same body again under a new delivery id.
func (s *Service) Redeliver(ctx context.Context, userID, webhookID, deliveryID string) (*Delivery, error) {
	if _, err := s.Get(ctx, userID, webhookID); err != nil {
		return nil, err
	}
	var event, payload string
	err := s.db.QueryRowContext(ctx, `SELECT event, payload FROM webhook_deliveries WHERE id = ? AND webhook_id = ?`, deliveryID, webhookID).Scan(&event, &payload)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	id := ids.New()
	body, err := WithDeliveryID([]byte(payload), id)
	if err != nil {
		return nil, fmt.Errorf("rewrite payload: %w", err)
	}
	now := s.nowMs()
	if _, err := s.db.ExecContext(ctx, `INSERT INTO webhook_deliveries(id,webhook_id,event,payload,status,next_attempt_at,created_at) VALUES(?,?,?,?,'pending',?,?)`,
		id, webhookID, event, string(body), now, now); err != nil {
		return nil, fmt.Errorf("queue redelivery: %w", err)
	}
	s.Wake()
	return s.delivery(ctx, id)
}

// Test sends a ping right away, records it in the log and returns the result.
// A ping is attempted once, never retried, and does not count toward auto-disable.
func (s *Service) Test(ctx context.Context, userID, webhookID string) (*Delivery, error) {
	w, err := s.Get(ctx, userID, webhookID)
	if err != nil {
		return nil, err
	}
	id := ids.New()
	now := s.nowMs()
	body, err := BuildPayload(id, w.ID, EventPing, now, "server", nil, "", nil, nil)
	if err != nil {
		return nil, err
	}
	if _, err := s.db.ExecContext(ctx, `INSERT INTO webhook_deliveries(id,webhook_id,event,payload,status,created_at) VALUES(?,?,?,?,'pending',?)`,
		id, w.ID, EventPing, string(body), now); err != nil {
		return nil, fmt.Errorf("record ping: %w", err)
	}
	res := s.send(ctx, queued{id: id, webhookID: w.ID, event: EventPing, payload: body, url: w.URL, secret: w.secret})
	if err := s.record(ctx, queued{id: id, webhookID: w.ID, event: EventPing, attempts: 0}, res, true); err != nil {
		return nil, err
	}
	return s.delivery(ctx, id)
}

// ---- event intake ----

type subscription struct {
	id        string
	events    []string
	projectID string
}

// Observe is the sync.Observer: it turns committed winning changes into queued
// deliveries for the user's enabled, subscribed webhooks. It runs after the
// batch committed and must not fail the write, so errors are logged.
func (s *Service) Observe(ctx context.Context, changes []opsync.Change) {
	if len(changes) == 0 {
		return
	}
	ctx = context.WithoutCancel(ctx)
	if err := s.enqueue(ctx, changes); err != nil {
		s.log.Error("webhooks: enqueue failed", "err", err)
	}
}

func (s *Service) enqueue(ctx context.Context, changes []opsync.Change) error {
	var rows []queuedRow
	now := s.nowMs()
	// Everyone who can see a change's scope is told through their own webhooks
	// (project-sharing): the author for personal data, every member of a shared
	// project. Each payload is built from that member's view of the entity.
	usersByScope := map[string][]string{}
	subsByUser := map[string][]subscription{}
	for _, c := range changes {
		// Opaque documents (task.notes_doc) are not part of a delivery; a change
		// that touched nothing else (a merged note republished with the same
		// text) is not an event (collaborative-rich-text).
		if c = withoutDocFields(c); len(c.Fields) == 0 {
			continue
		}
		// Imports and their undo are reported once per job by ObserveImport
		// (harden-server-edges), not once per written entity.
		if c.Origin == importer.Device {
			continue
		}
		users, ok := usersByScope[c.ScopeID]
		if !ok {
			if c.ScopeID == "" {
				users = []string{c.UserID}
			} else {
				var err error
				if users, err = s.sync.ScopeUsers(ctx, c.ScopeID); err != nil {
					return err
				}
			}
			usersByScope[c.ScopeID] = users
		}
		event := EventFor(c)
		actor := s.actorOf(ctx, c)
		for _, userID := range users {
			subs, ok := subsByUser[userID]
			if !ok {
				var err error
				if subs, err = s.subscriptions(ctx, userID); err != nil {
					return err
				}
				subsByUser[userID] = subs
			}
			var entity opsync.Entity
			loaded := false
			var related map[string]opsync.Entity
			for _, sub := range subs {
				if !slices.Contains(sub.events, event) || !s.matchesProject(ctx, userID, sub.projectID, c, &entity, &loaded) {
					continue
				}
				if !loaded {
					var err error
					if entity, err = s.sync.Get(ctx, userID, c.Entity, c.EntityID); err != nil {
						return err
					}
					loaded = true
				}
				if c.Entity == "note" {
					row, err := s.queueNote(ctx, sub, userID, event, c, now)
					if err != nil {
						return err
					}
					if row != nil {
						rows = append(rows, *row)
					}
					continue
				}
				if c.Entity == "comment" && related == nil {
					kind, parent, err := s.commentParent(ctx, userID, entity)
					if err != nil {
						return err
					}
					related = map[string]opsync.Entity{kind: parent}
				}
				id := ids.New()
				body, err := BuildPayload(id, sub.id, event, now, c.Origin, actor, c.Entity, entity, c.Fields, related)
				if err != nil {
					return err
				}
				rows = append(rows, queuedRow{id, sub.id, event, string(body)})
			}
		}
	}
	return s.insertQueued(ctx, rows, now)
}

// actorOf is who made a change (webhook-actor): the batch's author, or nil for
// a routine's change, which no person made.
func (s *Service) actorOf(ctx context.Context, c opsync.Change) *Actor {
	if SourceFor(c.Origin) == "rule" {
		return nil
	}
	return s.actor(ctx, c.UserID)
}

// actor names one account: its id and display name (else its email).
func (s *Service) actor(ctx context.Context, userID string) *Actor {
	if userID == "" {
		return nil
	}
	return &Actor{ID: userID, Name: s.sync.UserNames(ctx, []string{userID})[userID]}
}

// queuedRow is one delivery about to be queued.
type queuedRow struct{ id, webhookID, event, payload string }

// insertQueued stores pending deliveries in one transaction and wakes the worker.
func (s *Service) insertQueued(ctx context.Context, rows []queuedRow, now int64) error {
	if len(rows) == 0 {
		return nil
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, r := range rows {
		if _, err := tx.ExecContext(ctx, `INSERT INTO webhook_deliveries(id,webhook_id,event,payload,status,next_attempt_at,created_at) VALUES(?,?,?,?,'pending',?,?)`,
			r.id, r.webhookID, r.event, r.payload, now, now); err != nil {
			return err
		}
	}
	if err := tx.Commit(); err != nil {
		return err
	}
	s.Wake()
	return nil
}

// ObserveImport is the importer's summary observer (harden-server-edges): one
// finished import job or undo becomes at most one delivery per subscribed
// webhook. The importing user's webhooks see every touched project; members of
// a touched shared project are told through their own webhooks with the shared
// projects they belong to. Errors are logged; the import is already done.
func (s *Service) ObserveImport(ctx context.Context, sum importer.Summary) {
	ctx = context.WithoutCancel(ctx)
	if err := s.enqueueImport(ctx, sum); err != nil {
		s.log.Error("webhooks: enqueue import summary failed", "err", err)
	}
}

func (s *Service) enqueueImport(ctx context.Context, sum importer.Summary) error {
	if !KnownEvent(sum.Event) {
		return fmt.Errorf("unknown import event %q", sum.Event)
	}
	visible := map[string][]string{sum.UserID: slices.Clone(sum.ProjectIDs)}
	for _, pid := range sum.ProjectIDs {
		members, err := s.sync.ScopeUsers(ctx, opsync.ProjectScope(pid))
		if err != nil {
			return err
		}
		for _, u := range members {
			if u != sum.UserID {
				visible[u] = append(visible[u], pid)
			}
		}
	}
	users := make([]string, 0, len(visible))
	for u := range visible {
		users = append(users, u)
	}
	slices.Sort(users)
	now := s.nowMs()
	by := s.actor(ctx, sum.UserID)
	var rows []queuedRow
	for _, userID := range users {
		subs, err := s.subscriptions(ctx, userID)
		if err != nil {
			return err
		}
		for _, sub := range subs {
			if !slices.Contains(sub.events, sum.Event) || (sub.projectID != "" && !slices.Contains(visible[userID], sub.projectID)) {
				continue
			}
			id := ids.New()
			body, err := BuildImportPayload(id, sub.id, now, sum, by, visible[userID])
			if err != nil {
				return err
			}
			rows = append(rows, queuedRow{id, sub.id, sum.Event, string(body)})
		}
	}
	return s.insertQueued(ctx, rows, now)
}

func (s *Service) subscriptions(ctx context.Context, userID string) ([]subscription, error) {
	return store.AppendRows(ctx, s.db, nil, func(row store.Scanner) (sub subscription, err error) {
		var events string
		if err := row.Scan(&sub.id, &events, &sub.projectID); err != nil {
			return sub, err
		}
		err = json.Unmarshal([]byte(events), &sub.events)
		return sub, err
	}, `SELECT id, events, COALESCE(project_id,'') FROM webhooks WHERE user_id = ? AND enabled = 1`, userID)
}

// matchesProject applies a webhook's project filter. A project event matches its
// own id; a task event matches the task's current project or, for a move, the
// project it left. The entity is loaded lazily and cached by the caller.
func (s *Service) matchesProject(ctx context.Context, userID, filter string, c opsync.Change, entity *opsync.Entity, loaded *bool) bool {
	if filter == "" {
		return true
	}
	if c.Entity == "project" {
		return c.EntityID == filter
	}
	if c.Entity == "comment" {
		return s.commentInProject(ctx, userID, filter, c, entity, loaded)
	}
	if fc, ok := c.Fields["project_id"]; ok && (opsync.StringOf(fc.From) == filter || opsync.StringOf(fc.To) == filter) {
		return true
	}
	if !*loaded {
		e, err := s.sync.Get(ctx, userID, c.Entity, c.EntityID)
		if err != nil {
			s.log.Error("webhooks: load entity", "err", err)
			return false
		}
		*entity, *loaded = e, true
	}
	return *entity != nil && opsync.StringOf((*entity)["project_id"]) == filter
}

// commentInProject matches a project filter against the comment's task, or
// its note for a comment on a note's passage (agent-note-comments D5).
func (s *Service) commentInProject(ctx context.Context, userID, filter string, c opsync.Change, entity *opsync.Entity, loaded *bool) bool {
	if !*loaded {
		e, err := s.sync.Get(ctx, userID, c.Entity, c.EntityID)
		if err != nil {
			s.log.Error("webhooks: load entity", "err", err)
			return false
		}
		*entity, *loaded = e, true
	}
	_, parent, err := s.commentParent(ctx, userID, *entity)
	if err != nil {
		s.log.Error("webhooks: load comment parent", "err", err)
		return false
	}
	return parent != nil && opsync.StringOf(parent["project_id"]) == filter
}

// commentParent is what a comment is on: ("note", the note) for a comment on a
// note's passage, else ("task", the task); the entity is nil when it cannot be read.
func (s *Service) commentParent(ctx context.Context, userID string, comment opsync.Entity) (string, opsync.Entity, error) {
	if comment == nil {
		return "task", nil, nil
	}
	if nid := opsync.StringOf(comment["note_id"]); nid != "" {
		note, err := s.sync.Get(ctx, userID, "note", nid)
		return "note", note, err
	}
	tid := opsync.StringOf(comment["task_id"])
	if tid == "" {
		return "task", nil, nil
	}
	task, err := s.sync.Get(ctx, userID, "task", tid)
	return "task", task, err
}
