package push

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/pushrelay"
	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Notices other than reminders for a closed iPhone app (OpenSpec change
// iphone-notices). The kinds a browser can choose (Assigned to me, Mentions,
// Ready to start, Task page activity, Completed, Routine notices) are chosen
// per registration. An event of a chosen kind is kept here for the device, and
// a notice wake asks the relay for a generic alert; the notification extension
// then fetches what happened with the device's due token (Notices). The relay
// is told only "a notice": never which kind, for whom or about what.

const (
	// NoticeKeep is how long a notice waits to be fetched.
	NoticeKeep = 24 * time.Hour
	// maxNotices is how many notices a device keeps; older ones are dropped.
	maxNotices = 20
	// NoticesAnswered is how many notices one fetch answers, newest first; the
	// rest are counted.
	NoticesAnswered = 5
	// noticeSettle gathers the events of one moment (a task created with its
	// assignee and a mention) in one wake.
	noticeSettle = 3 * time.Second
	// noticeRetryPause is the pause after a notice wake the relay did not take.
	noticeRetryPause = 30 * time.Second
	// noticeRetryWindow is how long a notice wake is tried.
	noticeRetryWindow = time.Hour
	// unknownKindPause holds notices after an older relay refused the kind.
	unknownKindPause = 6 * time.Hour
)

// Notice keeps an event for every iPhone registration of uid that chose its
// kind, and queues a notice wake for each. It does nothing while the owner's
// switch is off. The payload is what a browser would get with titles; titles
// are left out when the notice is fetched, as the device and the account allow.
func (a *Apple) Notice(ctx context.Context, uid string, wants func(Notify) bool, p any) error {
	if !a.on(ctx) {
		return nil
	}
	devices, err := a.Devices(ctx, uid)
	if err != nil {
		return err
	}
	raw, err := json.Marshal(p)
	if err != nil {
		return err
	}
	now := a.now().UnixMilli()
	queued := false
	for _, d := range devices {
		if !wants(d.Notify) || d.Renew {
			continue
		}
		if err := a.keepNotice(ctx, d.ID, raw, now); err != nil {
			return err
		}
		queued = true
	}
	if queued {
		a.signal()
	}
	return nil
}

// keepNotice stores one notice for a registration and queues its wake.
func (a *Apple) keepNotice(ctx context.Context, id string, payload []byte, now int64) error {
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if _, err := tx.ExecContext(ctx, `INSERT INTO apple_notices(registration_id, payload, created_at) VALUES(?,?,?)`, id, string(payload), now); err != nil {
		return fmt.Errorf("keep notice: %w", err)
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM apple_notices WHERE registration_id = ? AND (created_at < ? OR id NOT IN
		(SELECT id FROM apple_notices WHERE registration_id = ? ORDER BY id DESC LIMIT ?))`,
		id, now-NoticeKeep.Milliseconds(), id, maxNotices); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `INSERT OR IGNORE INTO apple_device_notices(registration_id) VALUES(?)`, id); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE apple_device_notices SET pending_notice_at = ? WHERE registration_id = ? AND pending_notice_at IS NULL`,
		now+noticeSettle.Milliseconds(), id); err != nil {
		return err
	}
	return tx.Commit()
}

// storeNotices writes a renewed registration's kinds and notice counters.
func storeNotices(ctx context.Context, tx *sql.Tx, id string, old *AppleDevice) error {
	notify, err := json.Marshal(old.Notify)
	if err != nil {
		return err
	}
	sent, err := json.Marshal(append([]int64{}, old.NoticeSent...))
	if err != nil {
		return err
	}
	_, err = tx.ExecContext(ctx, `INSERT INTO apple_device_notices(registration_id, notify, notice_held, notice_sent) VALUES(?,?,?,?)`,
		id, string(notify), old.NoticeHeld, string(sent))
	return err
}

// SetNotify sets the kinds a registration of uid gets; ErrNotFound for none.
func (a *Apple) SetNotify(ctx context.Context, uid, id string, patch NotifyPatch) (*AppleDevice, error) {
	d, err := a.Device(ctx, uid, id)
	if err != nil {
		return nil, err
	}
	n := patch.Over(d.Notify)
	raw, err := json.Marshal(n)
	if err != nil {
		return nil, err
	}
	if _, err := a.db.ExecContext(ctx, `INSERT INTO apple_device_notices(registration_id, notify) VALUES(?,?)
		ON CONFLICT(registration_id) DO UPDATE SET notify = excluded.notify`, d.ID, string(raw)); err != nil {
		return nil, fmt.Errorf("store notice kinds: %w", err)
	}
	// With every kind off, the waiting notices go too.
	if !n.anyNotice() {
		if _, err := a.db.ExecContext(ctx, `DELETE FROM apple_notices WHERE registration_id = ?`, d.ID); err != nil {
			return nil, err
		}
	}
	d.Notify = n
	return d, nil
}

// anyNotice reports whether n chose a kind other than reminders.
func (n Notify) anyNotice() bool {
	return n.Assigned || n.Mentioned || n.Unblocked || n.Page || n.Status || n.Routine
}

// NoticeItem is one notice the notices route answers: a TaskPayload or a
// ListPayload as a browser gets it, and when it happened.
type NoticeItem struct {
	Type      string   `json:"type"`
	TaskID    string   `json:"taskId,omitempty"`
	ProjectID string   `json:"projectId,omitempty"`
	ActorName string   `json:"actorName"`
	Completed *bool    `json:"completed,omitempty"`
	RuleID    string   `json:"ruleId,omitempty"`
	RunID     string   `json:"runId,omitempty"`
	Others    int      `json:"others,omitempty"`
	Count     int      `json:"count,omitempty"`
	TaskIDs   []string `json:"taskIds,omitempty"`
	Title     string   `json:"title,omitempty"`
	Text      string   `json:"text,omitempty"`
	Titles    []string `json:"titles,omitempty"`
	At        int64    `json:"at"`
}

// Notices answers d's waiting notices, newest first, at most NoticesAnswered,
// and how many more there were; all of them are gone afterwards. Titles and
// texts are left out unless the device includes titles and the account is not
// end-to-end encrypted, and a notice about a task d's user can no longer see
// is not answered.
func (a *Apple) Notices(ctx context.Context, d *AppleDevice) ([]NoticeItem, int, error) {
	now := a.now().UnixMilli()
	type row struct {
		id      int64
		payload string
		at      int64
	}
	rows, err := store.AppendRows(ctx, a.db, nil, func(s store.Scanner) (r row, err error) {
		return r, s.Scan(&r.id, &r.payload, &r.at)
	}, `SELECT id, payload, created_at FROM apple_notices WHERE registration_id = ? AND created_at >= ? ORDER BY id DESC`,
		d.ID, now-NoticeKeep.Milliseconds())
	if err != nil {
		return nil, 0, fmt.Errorf("notices: %w", err)
	}
	if len(rows) > 0 {
		if _, err := a.db.ExecContext(ctx, `DELETE FROM apple_notices WHERE registration_id = ? AND id <= ?`, d.ID, rows[0].id); err != nil {
			return nil, 0, err
		}
	}
	titles := d.IncludeContent
	if titles {
		enc, err := e2ee.NewStore(a.db).Enabled(ctx, d.UserID)
		if err != nil {
			return nil, 0, err
		}
		titles = !enc
	}
	out := []NoticeItem{}
	more := 0
	for _, r := range rows {
		var p NoticeItem
		if json.Unmarshal([]byte(r.payload), &p) != nil {
			continue
		}
		if ok, err := a.mayShow(ctx, d.UserID, p); err != nil {
			return nil, 0, err
		} else if !ok {
			continue
		}
		if len(out) == NoticesAnswered {
			more++
			continue
		}
		p.At = r.at
		if !titles {
			p.Title, p.Text, p.Titles = "", "", nil
		}
		out = append(out, p)
	}
	return out, more, nil
}

// mayShow reports whether uid can still see what p is about: its task, or
// for a shared list's changes, the list (membership can end meanwhile).
func (a *Apple) mayShow(ctx context.Context, uid string, p NoticeItem) (bool, error) {
	if p.TaskID != "" {
		t, err := a.sync.Get(ctx, uid, "task", p.TaskID)
		if err != nil || t == nil || t.Deleted() {
			return false, err
		}
	}
	if p.ProjectID != "" {
		var member bool
		if err := a.db.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?)`,
			p.ProjectID, uid).Scan(&member); err != nil || !member {
			return false, err
		}
	}
	return true, nil
}

// sendNotice sends d's queued notice wake, under the relay's caps without
// asking it, and obeys its Retry-After. Taken off the queue first, so a notice
// kept while this one is on its way queues the next. gone reports that d can
// be sent nothing more.
func (a *Apple) sendNotice(ctx context.Context, d *AppleDevice) (gone bool, err error) {
	queued := *d.PendingNoticeAt
	claim, err := a.db.ExecContext(ctx, `UPDATE apple_device_notices SET pending_notice_at = NULL, notice_after = 0
		WHERE registration_id = ? AND pending_notice_at = ?`, d.ID, queued)
	if err != nil {
		return false, err
	}
	if n, err := claim.RowsAffected(); err != nil || n == 0 {
		return false, err
	}
	now := a.now()
	ctx2 := context.WithoutCancel(ctx)
	// again queues the wake for t, unless notices have waited too long by then.
	again := func(t time.Time) error {
		if t.Sub(time.UnixMilli(queued)) > noticeRetryWindow {
			return nil
		}
		_, err := a.db.ExecContext(ctx2, `UPDATE apple_device_notices SET pending_notice_at = COALESCE(pending_notice_at, ?),
			notice_after = MAX(notice_after, ?) WHERE registration_id = ?`, queued, t.UnixMilli(), d.ID)
		return err
	}
	if free := capFree(d.NoticeSent, now, pushrelay.NoticePerDeviceHour, pushrelay.NoticePerDeviceDay); free.After(now) {
		return false, again(free)
	}
	res, after, werr := a.Wake(ctx, d, pushrelay.KindNotice)
	switch res {
	case WakeSent:
		return false, errors.Join(werr, a.countNotice(ctx2, d))
	case WakeGone, WakeRenew:
		return true, werr
	case WakeLimited:
		until := a.now().Add(after)
		return false, errors.Join(werr, a.holdNotices(ctx2, d, until), again(until))
	case WakeUnknownKind:
		// An older relay: try again later, and leave the reminders alone.
		return false, a.holdNotices(ctx2, d, a.now().Add(unknownKindPause))
	}
	return false, errors.Join(werr, again(now.Add(noticeRetryPause)))
}

func (a *Apple) holdNotices(ctx context.Context, d *AppleDevice, until time.Time) error {
	_, err := a.db.ExecContext(ctx, `UPDATE apple_device_notices SET notice_held = ? WHERE registration_id = ?`, until.UnixMilli(), d.ID)
	return err
}

// countNotice notes a notice wake sent now, keeping those of the last day.
func (a *Apple) countNotice(ctx context.Context, d *AppleDevice) error {
	now := a.now()
	day := now.Add(-24 * time.Hour).UnixMilli()
	d.NoticeSent = append(slices.DeleteFunc(d.NoticeSent, func(t int64) bool { return t <= day }), now.UnixMilli())
	raw, err := json.Marshal(d.NoticeSent)
	if err != nil {
		return err
	}
	_, err = a.db.ExecContext(ctx, `UPDATE apple_device_notices SET notice_sent = ? WHERE registration_id = ?`, string(raw), d.ID)
	return err
}

// noticeSink is what Service needs of Apple.
type noticeSink interface {
	Notice(ctx context.Context, uid string, wants func(Notify) bool, p any) error
}

var _ noticeSink = (*Apple)(nil)
