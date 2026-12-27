package notify

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Retention: read notifications older than this are removed by Sweep. Unread
// ones are kept until read, whatever their age.
const Retention = 90 * 24 * time.Hour

// MaxList bounds one GET /api/v1/notifications response (newest first).
const MaxList = 200

// ErrNotFound: no notification with this id belongs to the caller.
var ErrNotFound = errors.New("notification not found")

// Notification is one stored in-app notification.
type Notification struct {
	ID        string          `json:"id"`
	Kind      string          `json:"kind"`
	Payload   json.RawMessage `json:"payload"`
	CreatedAt int64           `json:"createdAt"`
	ReadAt    *int64          `json:"readAt"`
}

// InApp is the Sink that stores notifications in the `notifications` table for
// the recipient to list and mark read. Notifications are server-side account
// data like sessions: they are not written to the op log.
type InApp struct {
	db  *sql.DB
	log *slog.Logger
	now func() time.Time
}

// NewInApp wires an InApp sink on the server database. log may be nil.
func NewInApp(db *sql.DB, log *slog.Logger) *InApp {
	if log == nil {
		log = slog.Default()
	}
	return &InApp{db: db, log: log, now: time.Now}
}

// insert stores one notification of kind for userID with event as its JSON
// payload. A failure is logged: notifications never fail the sync that caused them.
func (n *InApp) insert(ctx context.Context, userID, kind string, event any) {
	payload, err := json.Marshal(event)
	if err == nil {
		_, err = n.db.ExecContext(ctx, `INSERT INTO notifications(id,user_id,kind,payload,created_at) VALUES(?,?,?,?,?)`,
			ids.New(), userID, kind, string(payload), n.now().UnixMilli())
	}
	if err != nil {
		n.log.Error("store notification", "kind", kind, "err", err)
	}
}

// Assigned stores an "assigned" notification for the assignee.
func (n *InApp) Assigned(ctx context.Context, e Assigned) {
	n.insert(ctx, e.AssigneeID, KindAssigned, e)
}

// Mentioned stores a "mentioned" notification for the mentioned member
// (OpenSpec change `comments-and-activity`).
func (n *InApp) Mentioned(ctx context.Context, e Mentioned) {
	n.insert(ctx, e.RecipientID, KindMentioned, e)
}

// Unblocked stores an "unblocked" notification for the assignee (task-dependencies).
func (n *InApp) Unblocked(ctx context.Context, e Unblocked) {
	n.insert(ctx, e.AssigneeID, KindUnblocked, e)
}

// PageActivity stores a task page notification for its publisher (task-pages D9).
func (n *InApp) PageActivity(ctx context.Context, e PageEvent) {
	n.insert(ctx, e.PublisherID, e.Kind, e)
}

// RuleFired stores a rule_fired notification for the rule's author (automation-rules).
func (n *InApp) RuleFired(ctx context.Context, e RuleEvent) {
	n.insert(ctx, e.UserID, KindRuleFired, e)
}

// RoutineNotice stores a routine notification (a Notify me step) for the
// routine's user.
func (n *InApp) RoutineNotice(ctx context.Context, e RoutineNotice) {
	n.insert(ctx, e.UserID, KindRoutine, e)
}

// RoutineFailed stores a routine_failed notification, one per routine and
// day: a later failure of the same day counts up, points at its run and makes
// the notification unread again (routines-editor D11).
func (n *InApp) RoutineFailed(ctx context.Context, a RoutineAlert) {
	var id, payload string
	err := n.db.QueryRowContext(ctx, `SELECT id, payload FROM notifications WHERE user_id = ? AND kind = ?
		AND json_extract(payload, '$.ruleId') = ? AND json_extract(payload, '$.day') = ? ORDER BY created_at DESC LIMIT 1`,
		a.UserID, KindRoutineFailed, a.RuleID, a.Day).Scan(&id, &payload)
	if errors.Is(err, sql.ErrNoRows) {
		a.Count = 1
		n.insert(ctx, a.UserID, KindRoutineFailed, a)
		return
	}
	if err == nil {
		var old RoutineAlert
		_ = json.Unmarshal([]byte(payload), &old)
		a.Count = max(old.Count, 1) + 1
		var b []byte
		if b, err = json.Marshal(a); err == nil {
			_, err = n.db.ExecContext(ctx, `UPDATE notifications SET payload = ?, created_at = ?, read_at = NULL WHERE id = ?`, string(b), n.now().UnixMilli(), id)
		}
	}
	if err != nil {
		n.log.Error("store notification", "kind", KindRoutineFailed, "err", err)
	}
}

// RoutineProposal stores a routine_proposal notification: a routine's AI step
// left a proposal waiting (routines-ai-step D2). Count is the proposal's items.
func (n *InApp) RoutineProposal(ctx context.Context, a RoutineAlert) {
	n.insert(ctx, a.UserID, KindRoutineProposal, a)
}

// RoutinePausedShared stores a routine_paused_shared notification for one
// member of the routine's project (routines-shared D9).
func (n *InApp) RoutinePausedShared(ctx context.Context, e RoutinePausedShared) {
	n.insert(ctx, e.UserID, KindRoutinePausedShared, e)
}

// RulePaused stores a rule_paused notification for the rule's author.
func (n *InApp) RulePaused(ctx context.Context, e RuleEvent) {
	n.insert(ctx, e.UserID, KindRulePaused, e)
}

// MemberInvited stores a member_invitation notification for the invitee (member-add-consent).
func (n *InApp) MemberInvited(ctx context.Context, e MemberInvited) {
	n.insert(ctx, e.RecipientID, KindMemberInvitation, e)
}

// MarkInvitationRead marks userID's notification about invitationID read, once
// the invitation was answered or cancelled (member-add-consent D5).
func (n *InApp) MarkInvitationRead(ctx context.Context, userID, invitationID string) error {
	_, err := n.db.ExecContext(ctx, `UPDATE notifications SET read_at = ? WHERE user_id = ? AND kind = ? AND read_at IS NULL
		AND json_extract(payload, '$.invitationId') = ?`, n.now().UnixMilli(), userID, KindMemberInvitation, invitationID)
	return err
}

// HabitPartner stores a habit partner notification (habit-partners).
func (n *InApp) HabitPartner(ctx context.Context, e HabitPartnerEvent) {
	n.insert(ctx, e.RecipientID, e.Kind, e)
}

// MarkHabitInvitationRead marks userID's notification about a partner
// invitation read, once it was answered.
func (n *InApp) MarkHabitInvitationRead(ctx context.Context, userID, partnershipID string) error {
	_, err := n.db.ExecContext(ctx, `UPDATE notifications SET read_at = ? WHERE user_id = ? AND kind = ? AND read_at IS NULL
		AND json_extract(payload, '$.partnershipId') = ?`, n.now().UnixMilli(), userID, KindHabitInvitation, partnershipID)
	return err
}

// ForgetHabitPartnership deletes both people's notifications about a
// partnership that ended (habit-partners: stopping deletes every cheer).
func (n *InApp) ForgetHabitPartnership(ctx context.Context, userIDs []string, partnershipID string) error {
	for _, uid := range userIDs {
		if _, err := n.db.ExecContext(ctx, `DELETE FROM notifications WHERE user_id = ? AND kind IN (?, ?, ?)
			AND json_extract(payload, '$.partnershipId') = ?`, uid, KindHabitInvitation, KindHabitCheer, KindHabitThanks, partnershipID); err != nil {
			return err
		}
	}
	return nil
}

// List returns the user's notifications, newest first, and the number unread.
func (n *InApp) List(ctx context.Context, userID string) ([]Notification, int, error) {
	out, err := store.AppendRows(ctx, n.db, []Notification{}, func(row store.Scanner) (Notification, error) {
		var x Notification
		var payload string
		var read sql.NullInt64
		if err := row.Scan(&x.ID, &x.Kind, &payload, &x.CreatedAt, &read); err != nil {
			return x, err
		}
		x.Payload = json.RawMessage(payload)
		if read.Valid {
			v := read.Int64
			x.ReadAt = &v
		}
		return x, nil
	}, `SELECT id, kind, payload, created_at, read_at FROM notifications
		WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ?`, userID, MaxList)
	if err != nil {
		return nil, 0, fmt.Errorf("list notifications: %w", err)
	}
	var unread int
	if err := n.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM notifications WHERE user_id = ? AND read_at IS NULL`, userID).Scan(&unread); err != nil {
		return nil, 0, err
	}
	return out, unread, nil
}

// MarkRead marks one of the user's notifications read (idempotent). Another
// account's notification is reported as ErrNotFound and left unchanged.
func (n *InApp) MarkRead(ctx context.Context, userID, id string) error {
	var read sql.NullInt64
	err := n.db.QueryRowContext(ctx, `SELECT read_at FROM notifications WHERE id = ? AND user_id = ?`, id, userID).Scan(&read)
	if errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	}
	if err != nil || read.Valid {
		return err
	}
	_, err = n.db.ExecContext(ctx, `UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ?`, n.now().UnixMilli(), id, userID)
	return err
}

// Sweep deletes read notifications older than Retention. It runs when a
// tenant opens and then from the housekeeping job when NextSweep passes.
func (n *InApp) Sweep(ctx context.Context) (int64, error) {
	cutoff := n.now().Add(-Retention).UnixMilli()
	r, err := n.db.ExecContext(ctx, `DELETE FROM notifications WHERE read_at IS NOT NULL AND created_at < ?`, cutoff)
	if err != nil {
		return 0, fmt.Errorf("sweep notifications: %w", err)
	}
	return r.RowsAffected()
}

// NextSweep is when the oldest read notification passes Retention; ok is
// false when there is none (the housekeeping job's deadline, internal/jobs).
func (n *InApp) NextSweep(ctx context.Context) (time.Time, bool, error) {
	var at sql.NullInt64
	if err := n.db.QueryRowContext(ctx, `SELECT MIN(created_at) FROM notifications WHERE read_at IS NOT NULL`).Scan(&at); err != nil || !at.Valid {
		return time.Time{}, false, err
	}
	return time.UnixMilli(at.Int64).Add(Retention), true, nil
}

// List alert bounds (shared-list-alerts D4): the names and the distinct tasks
// one bell entry keeps; its count stops at maxListTasks.
const (
	maxListActors = 5
	maxListTasks  = 50
)

// ListAlert is the payload of a list_changed notification: one per recipient
// and project while unread. Actors and ActorNames are newest first; TaskIDs
// are distinct, oldest first, and Count is len(TaskIDs).
type ListAlert struct {
	ProjectID   string   `json:"projectId"`
	ProjectName string   `json:"projectName"`
	Actors      []string `json:"actorIds"`
	ActorNames  []string `json:"actorNames"`
	TaskIDs     []string `json:"taskIds"`
	Count       int      `json:"count"`
	At          int64    `json:"at"`
}

// merge adds e to a: its actor first, its new tasks last, within the bounds.
func (a ListAlert) merge(e ListChanged) ListAlert {
	a.ProjectID, a.At = e.ProjectID, e.At
	if e.ProjectName != "" {
		a.ProjectName = e.ProjectName
	}
	actors, names := []string{e.ActorID}, []string{e.ActorName}
	for i, id := range a.Actors {
		if id != e.ActorID && len(actors) < maxListActors && i < len(a.ActorNames) {
			actors, names = append(actors, id), append(names, a.ActorNames[i])
		}
	}
	a.Actors, a.ActorNames = actors, names
	seen := make(map[string]bool, len(a.TaskIDs))
	for _, id := range a.TaskIDs {
		seen[id] = true
	}
	for _, id := range e.TaskIDs {
		if !seen[id] && len(a.TaskIDs) < maxListTasks {
			seen[id] = true
			a.TaskIDs = append(a.TaskIDs, id)
		}
	}
	a.Count = len(a.TaskIDs)
	return a
}

// ListChanged stores a list_changed notification, or adds to the recipient's
// unread one of the same project, which moves to the top (shared-list-alerts D4).
func (n *InApp) ListChanged(ctx context.Context, e ListChanged) {
	var id, payload string
	err := n.db.QueryRowContext(ctx, `SELECT id, payload FROM notifications WHERE user_id = ? AND kind = ? AND read_at IS NULL
		AND json_extract(payload, '$.projectId') = ? ORDER BY created_at DESC LIMIT 1`,
		e.RecipientID, KindListChanged, e.ProjectID).Scan(&id, &payload)
	if errors.Is(err, sql.ErrNoRows) {
		n.insert(ctx, e.RecipientID, KindListChanged, ListAlert{}.merge(e))
		return
	}
	if err == nil {
		var old ListAlert
		_ = json.Unmarshal([]byte(payload), &old)
		var b []byte
		if b, err = json.Marshal(old.merge(e)); err == nil {
			_, err = n.db.ExecContext(ctx, `UPDATE notifications SET payload = ?, created_at = ? WHERE id = ?`, string(b), n.now().UnixMilli(), id)
		}
	}
	if err != nil {
		n.log.Error("store notification", "kind", KindListChanged, "err", err)
	}
}
