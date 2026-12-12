package auth

import (
	"cmp"
	"context"
	"crypto/subtle"
	"database/sql"
	"errors"
	"regexp"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Task pages (OpenSpec change `task-pages`): one task published as a page that
// people without an account can open, reply to and tick. Server-side data like
// public links: never ops, never synced, only a hash of the secret stored. For a
// task the server holds as ciphertext the publisher's device uploads a snapshot
// encrypted with a share key the server never sees (design D3, D4).

// MaxTaskPageDays is the longest expiry; 0 means no expiry.
const MaxTaskPageDays = 90

// Task page limits (design D6, "Task page limits").
const (
	MaxActiveTaskPages   = 100
	MaxTaskPageSnapshot  = 256 << 10
	MaxTaskPageReply     = 16 << 10
	TaskPageSecretBytes  = 16 // 128 bits, 22 characters of base64url
	taskPageSecretLength = 22
)

var (
	// ErrTaskPageInvalid covers every unusable secret.
	ErrTaskPageInvalid = errors.New("this page is no longer available")
	// ErrTaskPageLimit: the account already has MaxActiveTaskPages active pages.
	ErrTaskPageLimit = errors.New("too many active task pages")
	// ErrNotEncryptedPage: a snapshot was sent for a page served live.
	ErrNotEncryptedPage = errors.New("this page is served live, it takes no snapshot")
)

// taskPageLabel is a label: 1–40 lowercase letters, digits and hyphens.
var taskPageLabel = regexp.MustCompile(`^[a-z0-9-]{1,40}$`)

// ValidTaskPageLabel reports whether s may be a page's label.
func ValidTaskPageLabel(s string) bool { return taskPageLabel.MatchString(s) }

// ValidTaskPageRights reports whether r is view, reply or tick.
func ValidTaskPageRights(r string) bool { return r == "view" || r == "reply" || r == "tick" }

// TaskPage is the publisher's view of a page. It never carries the secret.
type TaskPage struct {
	ID string `json:"id"`
	// Kind is "task" or "note" (note-public-links D1); a note page has an
	// empty TaskID and its note in NoteID.
	Kind       string  `json:"kind"`
	TaskID     string  `json:"taskId"`
	NoteID     string  `json:"noteId,omitempty"`
	UserID     string  `json:"createdBy"`
	Rights     string  `json:"rights"`
	Label      *string `json:"label"`
	IncludeMap bool    `json:"includeMap"`
	// IncludeComments: a note page that shows the note's open passage comments.
	IncludeComments bool   `json:"includeComments"`
	PublishedAt     int64  `json:"publishedAt"`
	ExpiresAt       *int64 `json:"expiresAt"`
	LastOpenedAt    *int64 `json:"lastOpenedAt"`
	Replies         int    `json:"replies"`
	Ticks           int    `json:"ticks"`
	Encrypted       bool   `json:"encrypted"`
	SnapshotVersion int64  `json:"snapshotVersion"`
	SnapshotAt      *int64 `json:"snapshotAt"`
	// WrappedKey is the share key encrypted with the account key: opaque to the
	// server, handed back to the publisher's devices only.
	WrappedKey *string `json:"wrappedKey,omitempty"`
	// PendingReplies counts encrypted guest replies waiting to be imported.
	PendingReplies int `json:"pendingReplies"`
}

// ResolvedTaskPage is an active page found by its secret, with the publisher's
// state for the use-time checks. Never sent to a guest as is.
type ResolvedTaskPage struct {
	TaskPage
	PublisherDeactivated bool
	Snapshot             []byte
	// IsRequestPage marks a desk request's page (desk-forms D6). It is the
	// page's own fact, so what the page hides never depends on the task's
	// current state.
	IsRequestPage bool
}

// PublishInput is a publish request the caller validated.
type PublishInput struct {
	// Kind is "task" (the default) or "note"; NoteID names the note of a note page.
	Kind       string
	NoteID     string
	TaskID     string
	Rights     string
	Label      string
	Days       int
	IncludeMap bool
	// IncludeComments is a note page's choice to show passage comments.
	IncludeComments bool
	// Snapshot and WrappedKey are set for an encrypted task (design D3).
	Snapshot   []byte
	WrappedKey string
	// Request marks a desk request's page (desk-forms D6): it does not count
	// toward MaxActiveTaskPages. MailTo, set only for a requester who proved
	// their address by confirming the submission, and Lang, their language,
	// are kept for the request emails (D8) until it is revoked.
	Request bool
	MailTo  string
	Lang    string
}

const taskPageColumns = `p.id, p.task_id, p.user_id, p.rights, p.label, p.include_map, p.published_at, p.expires_at, p.last_opened_at,
	p.replies, p.ticks, p.snapshot IS NOT NULL OR p.wrapped_key IS NOT NULL, p.snapshot_version, p.snapshot_at, p.wrapped_key,
	(SELECT COUNT(*) FROM task_page_replies r WHERE r.page_id = p.id), p.kind, COALESCE(p.note_id, ''), p.include_comments`

func scanTaskPage(sc interface{ Scan(...any) error }, extra ...any) (*TaskPage, error) {
	var p TaskPage
	var wrapped sql.NullString
	dest := append([]any{&p.ID, &p.TaskID, &p.UserID, &p.Rights, &p.Label, &p.IncludeMap, &p.PublishedAt, &p.ExpiresAt, &p.LastOpenedAt,
		&p.Replies, &p.Ticks, &p.Encrypted, &p.SnapshotVersion, &p.SnapshotAt, &wrapped, &p.PendingReplies, &p.Kind, &p.NoteID, &p.IncludeComments}, extra...)
	if err := sc.Scan(dest...); err != nil {
		return nil, err
	}
	if wrapped.Valid {
		p.WrappedKey = &wrapped.String
	}
	return &p, nil
}

// activeTaskPage is the SQL condition of an active page at time ?.
const activeTaskPage = `p.revoked_at IS NULL AND (p.expires_at IS NULL OR p.expires_at > ?)`

// pageItem is the SQL expression of the id a page publishes: its task or note.
const pageItem = `CASE p.kind WHEN 'note' THEN p.note_id ELSE p.task_id END`

// itemColumn is the column that names a page's item for kind, so a lookup uses
// that kind's one-active-page index.
func itemColumn(kind string) string {
	if kind == "note" {
		return "p.note_id"
	}
	return "p.task_id"
}

// pageKind is in.Kind with its default.
func (in PublishInput) pageKind() (kind, item string) {
	if in.Kind == "note" {
		return "note", in.NoteID
	}
	return "task", in.TaskID
}

// PublishTaskPage replaces the task's active page, if any, with a new one and
// returns it with its secret (returned once). The caller checked that publisher
// may publish the task. Replacing and publishing commit together with their
// audit events.
func (s *Service) PublishTaskPage(ctx context.Context, publisher *User, in PublishInput) (*TaskPage, string, error) {
	now := s.clock()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, "", err
	}
	defer tx.Rollback()
	kind, item := in.pageKind()
	// Task and note pages share the limit (note-public-links "Note page lifecycle
	// and limits"); the page this one replaces does not count.
	var active int
	// A desk request's page counts toward nothing (desk-forms D6).
	if err := tx.QueryRowContext(ctx, `SELECT COUNT(*) FROM task_pages p WHERE p.user_id = ? AND NOT (p.kind = ? AND `+pageItem+` = ?) AND `+activeTaskPage+`
		AND p.id NOT IN (SELECT page_id FROM request_pages)`,
		publisher.ID, kind, item, now.UnixMilli()).Scan(&active); err != nil {
		return nil, "", err
	}
	if active >= MaxActiveTaskPages && !in.Request {
		return nil, "", ErrTaskPageLimit
	}
	if err := revokePageTx(ctx, tx, s, publisher.ID, kind, item, now); err != nil {
		return nil, "", err
	}
	p := &TaskPage{ID: ids.New(), Kind: kind, UserID: publisher.ID, Rights: in.Rights, IncludeMap: in.IncludeMap, IncludeComments: in.IncludeComments, PublishedAt: now.UnixMilli()}
	var noteID any
	if kind == "note" {
		p.NoteID, noteID = item, item
	} else {
		p.TaskID = item
	}
	if in.Label != "" {
		p.Label = &in.Label
	}
	if in.Days > 0 {
		at := now.Add(time.Duration(in.Days) * 24 * time.Hour).UnixMilli()
		p.ExpiresAt = &at
	}
	var snapshot, wrapped any
	if in.WrappedKey != "" {
		wrapped, p.WrappedKey, p.Encrypted = in.WrappedKey, &in.WrappedKey, true
		if len(in.Snapshot) > 0 {
			snapshot, p.SnapshotVersion, p.SnapshotAt = in.Snapshot, 1, &p.PublishedAt
		}
	}
	secret := ids.Secret(TaskPageSecretBytes)
	if _, err := tx.ExecContext(ctx, `INSERT INTO task_pages(id,kind,task_id,note_id,user_id,secret_hash,rights,label,include_map,include_comments,expires_at,published_at,snapshot,snapshot_version,snapshot_at,wrapped_key)
		VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
		p.ID, p.Kind, p.TaskID, noteID, p.UserID, hashToken(secret), p.Rights, p.Label, p.IncludeMap, p.IncludeComments, p.ExpiresAt, p.PublishedAt, snapshot, p.SnapshotVersion, p.SnapshotAt, wrapped); err != nil {
		return nil, "", err
	}
	if in.Request {
		if _, err := tx.ExecContext(ctx, `INSERT INTO request_pages(page_id) VALUES(?)`, p.ID); err != nil {
			return nil, "", err
		}
	}
	if in.Request && in.MailTo != "" {
		if _, err := tx.ExecContext(ctx, `INSERT INTO request_page_mail(page_id, email, lang) VALUES(?,?,?)`, p.ID, in.MailTo, cmp.Or(in.Lang, "en")); err != nil {
			return nil, "", err
		}
	}
	if err := s.audit.RecordTx(ctx, tx, audit.TaskPagePublished(publisher.ID, p.ID, p.Rights)); err != nil {
		return nil, "", err
	}
	if err := tx.Commit(); err != nil {
		return nil, "", err
	}
	return p, secret, nil
}

// revokePageTx revokes the active page (if any) of a task or note (kind) and
// drops its snapshot, wrapped key and pending replies.
func revokePageTx(ctx context.Context, tx *sql.Tx, s *Service, actorID, kind, item string, now time.Time) error {
	var id string
	err := tx.QueryRowContext(ctx, `SELECT p.id FROM task_pages p WHERE p.kind = ? AND `+itemColumn(kind)+` = ? AND p.revoked_at IS NULL`, kind, item).Scan(&id)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE task_pages SET revoked_at = ?, snapshot = NULL, wrapped_key = NULL WHERE id = ?`, now.UnixMilli(), id); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM task_page_replies WHERE page_id = ?`, id); err != nil {
		return err
	}
	for _, q := range []string{`DELETE FROM request_page_mail WHERE page_id = ?`, `DELETE FROM request_page_links WHERE page_id = ?`} {
		if _, err := tx.ExecContext(ctx, q, id); err != nil {
			return err
		}
	}
	return s.audit.RecordTx(ctx, tx, audit.TaskPageRevoked(actorID, id))
}

// RevokeTaskPage revokes the task's active page; ErrNotFound when there is none.
func (s *Service) RevokeTaskPage(ctx context.Context, actorID, taskID string) error {
	return s.revokePage(ctx, actorID, "task", taskID)
}

// RevokeNotePage revokes the note's active page; ErrNotFound when there is none.
func (s *Service) RevokeNotePage(ctx context.Context, actorID, noteID string) error {
	return s.revokePage(ctx, actorID, "note", noteID)
}

// RevokeRequestPage revokes the task's active page when it is a request's page
// (desk-forms D8: its requester changed); ErrNotFound otherwise.
func (s *Service) RevokeRequestPage(ctx context.Context, actorID, taskID string) error {
	var n int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM task_pages p JOIN request_pages rq ON rq.page_id = p.id
		WHERE p.kind = 'task' AND p.task_id = ? AND `+activeTaskPage, taskID, s.clock().UnixMilli()).Scan(&n); err != nil {
		return err
	}
	if n == 0 {
		return ErrNotFound
	}
	return s.revokePage(ctx, actorID, "task", taskID)
}

func (s *Service) revokePage(ctx context.Context, actorID, kind, item string) error {
	if _, err := s.activePage(ctx, kind, item); err != nil {
		return err
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := revokePageTx(ctx, tx, s, actorID, kind, item, s.clock()); err != nil {
		return err
	}
	return tx.Commit()
}

// ActiveTaskPage returns the task's active page, or ErrNotFound.
func (s *Service) ActiveTaskPage(ctx context.Context, taskID string) (*TaskPage, error) {
	return s.activePage(ctx, "task", taskID)
}

// ActiveNotePage returns the note's active page, or ErrNotFound.
func (s *Service) ActiveNotePage(ctx context.Context, noteID string) (*TaskPage, error) {
	return s.activePage(ctx, "note", noteID)
}

func (s *Service) activePage(ctx context.Context, kind, item string) (*TaskPage, error) {
	p, err := scanTaskPage(s.db.QueryRowContext(ctx, `SELECT `+taskPageColumns+` FROM task_pages p WHERE p.kind = ? AND `+itemColumn(kind)+` = ? AND `+activeTaskPage,
		kind, item, s.clock().UnixMilli()))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	return p, err
}

// UserTaskPages lists the active pages a user published, task and note pages,
// newest first.
func (s *Service) UserTaskPages(ctx context.Context, userID string) ([]TaskPage, error) {
	return store.AppendRows(ctx, s.db, []TaskPage{}, func(row store.Scanner) (TaskPage, error) {
		p, err := scanTaskPage(row)
		if err != nil {
			return TaskPage{}, err
		}
		return *p, nil
	}, `SELECT `+taskPageColumns+` FROM task_pages p WHERE p.user_id = ? AND `+activeTaskPage+` ORDER BY p.published_at DESC`,
		userID, s.clock().UnixMilli())
}

// LookupTaskPage resolves a secret to its active page: the page's own secret,
// or one minted for a request email. Every failure is ErrTaskPageInvalid.
func (s *Service) LookupTaskPage(ctx context.Context, secret string) (*ResolvedTaskPage, error) {
	secret = strings.TrimSpace(secret)
	if len(secret) != taskPageSecretLength {
		return nil, ErrTaskPageInvalid
	}
	want := hashToken(secret)
	var stored string
	var deactivated sql.NullInt64
	var snapshot []byte
	var request bool
	// stored is the hash that matched: the page's own, or that of a secret
	// minted for a request email (request_page_links).
	p, err := scanTaskPage(s.db.QueryRowContext(ctx, `SELECT `+taskPageColumns+`,
		CASE WHEN p.secret_hash = ? THEN p.secret_hash ELSE (SELECT k.secret_hash FROM request_page_links k WHERE k.secret_hash = ? AND k.page_id = p.id) END,
		st.deactivated_at, p.snapshot, EXISTS(SELECT 1 FROM request_pages rq WHERE rq.page_id = p.id)
		FROM task_pages p LEFT JOIN user_status st ON st.user_id = p.user_id
		WHERE p.id IN (SELECT id FROM task_pages WHERE secret_hash = ? UNION ALL SELECT page_id FROM request_page_links WHERE secret_hash = ?)
		AND `+activeTaskPage, want, want, want, want, s.clock().UnixMilli()), &stored, &deactivated, &snapshot, &request)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrTaskPageInvalid
	}
	if err != nil {
		return nil, err
	}
	if subtle.ConstantTimeCompare([]byte(stored), []byte(want)) != 1 {
		return nil, ErrTaskPageInvalid
	}
	return &ResolvedTaskPage{TaskPage: *p, PublisherDeactivated: deactivated.Valid, Snapshot: snapshot, IsRequestPage: request}, nil
}

// TouchTaskPage stamps last_opened_at, at most once a minute.
func (s *Service) TouchTaskPage(ctx context.Context, id string) error {
	now := s.clock().UnixMilli()
	_, err := s.db.ExecContext(ctx, `UPDATE task_pages SET last_opened_at = ? WHERE id = ? AND (last_opened_at IS NULL OR last_opened_at < ?)`, now, id, now-60_000)
	return err
}

// RecordTaskPageAction counts a guest's reply or tick and remembers the name
// they typed for the op timestamp ts, so history can name them.
func (s *Service) RecordTaskPageAction(ctx context.Context, pageID string, ts int64, name string, reply bool) error {
	col := "ticks"
	if reply {
		col = "replies"
	}
	if _, err := s.db.ExecContext(ctx, `UPDATE task_pages SET `+col+` = `+col+` + 1 WHERE id = ?`, pageID); err != nil {
		return err
	}
	if name == "" {
		return nil
	}
	_, err := s.db.ExecContext(ctx, `INSERT OR REPLACE INTO task_page_actions(page_id, ts, name) VALUES(?,?,?)`, pageID, ts, name)
	return err
}

// TaskPageGuestName returns the name a guest typed for a page's write at ts
// ("" when unknown).
func (s *Service) TaskPageGuestName(ctx context.Context, pageID string, ts int64) (string, error) {
	var name string
	err := s.db.QueryRowContext(ctx, `SELECT name FROM task_page_actions WHERE page_id = ? AND ts = ?`, pageID, ts).Scan(&name)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	return name, err
}

// PutTaskPageSnapshot stores a newer encrypted snapshot of a page; a version not
// greater than the stored one changes nothing (design D3), so concurrent uploads
// converge on the newest. wrappedKey ("" to keep the stored one) is set when a
// page's task moved into an encrypted scope and a device sends its first snapshot.
func (s *Service) PutTaskPageSnapshot(ctx context.Context, pageID string, ciphertext []byte, version int64, wrappedKey string) error {
	var wk any
	if wrappedKey != "" {
		wk = wrappedKey
	}
	_, err := s.db.ExecContext(ctx, `UPDATE task_pages SET snapshot = ?, snapshot_version = ?, snapshot_at = ?, wrapped_key = COALESCE(?, wrapped_key)
		WHERE id = ? AND snapshot_version < ?`, ciphertext, version, s.clock().UnixMilli(), wk, pageID, version)
	return err
}

// DropTaskPageSnapshot forgets the snapshot and wrapped key of the task's active
// page when the task leaves an encrypted scope (lifecycle requirement).
func (s *Service) DropTaskPageSnapshot(ctx context.Context, pageID string) error {
	_, err := s.db.ExecContext(ctx, `UPDATE task_pages SET snapshot = NULL, wrapped_key = NULL, snapshot_version = 0, snapshot_at = NULL WHERE id = ?`, pageID)
	return err
}

// TaskPageReply is an encrypted guest reply waiting for a device.
type TaskPageReply struct {
	ID         string `json:"id"`
	Ciphertext string `json:"ciphertext"`
	CreatedAt  int64  `json:"createdAt"`
}

// AddTaskPageReply stores an encrypted guest reply.
func (s *Service) AddTaskPageReply(ctx context.Context, pageID, ciphertext string) (string, error) {
	id := ids.New()
	_, err := s.db.ExecContext(ctx, `INSERT INTO task_page_replies(id,page_id,ciphertext,created_at) VALUES(?,?,?,?)`, id, pageID, ciphertext, s.clock().UnixMilli())
	if err != nil {
		return "", err
	}
	_, err = s.db.ExecContext(ctx, `UPDATE task_pages SET replies = replies + 1 WHERE id = ?`, pageID)
	return id, err
}

// TaskPageReplies lists a page's pending encrypted replies, oldest first.
func (s *Service) TaskPageReplies(ctx context.Context, pageID string) ([]TaskPageReply, error) {
	return store.AppendRows(ctx, s.db, []TaskPageReply{}, func(row store.Scanner) (TaskPageReply, error) {
		var r TaskPageReply
		err := row.Scan(&r.ID, &r.Ciphertext, &r.CreatedAt)
		return r, err
	}, `SELECT id, ciphertext, created_at FROM task_page_replies WHERE page_id = ? ORDER BY created_at, id`, pageID)
}

// DeleteTaskPageReply confirms an imported reply; ErrNotFound when it is not
// pending on that page.
func (s *Service) DeleteTaskPageReply(ctx context.Context, pageID, replyID string) error {
	res, err := s.db.ExecContext(ctx, `DELETE FROM task_page_replies WHERE id = ? AND page_id = ?`, replyID, pageID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}
