package push

import (
	"cmp"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	gosync "sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/pushrelay"
	"github.com/OpenTodoApp/opentodo/internal/store"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// When the server wakes an iPhone (OpenSpec change ios-push-relay, design D8).
// Two wakes are queued on the registration and sent by a job of their own, so
// a slow relay never delays Web Push or the delivery channels:
//
//   - refresh, when a committed change touches a reminder the phone may have
//     scheduled (Observe), at most one every RefreshEvery;
//   - due, at a reminder's time, only when the phone's own schedule may miss it
//     (ReminderDue).

const (
	// RefreshEvery spaces a device's refresh wakes.
	RefreshEvery = 20 * time.Minute
	// refreshSettle gathers the edits of one moment (a task, then its
	// reminder) in the first refresh instead of leaving the rest for the next.
	refreshSettle = 10 * time.Second
	// refreshAhead: a reminder firing later than this wakes nobody; the phone
	// schedules seven days.
	refreshAhead = 8 * 24 * time.Hour
	// dueRetryWindow is how long after a reminder's time its due wake is tried.
	dueRetryWindow = 5 * time.Minute
	// dueRetryPause is the pause after a due wake the relay did not take.
	dueRetryPause = 30 * time.Second
	// wakeWorkers is how many devices are woken at the same time.
	wakeWorkers = 8
	// WakeRunBudget bounds one SendWakes; what is left is due on the next run.
	WakeRunBudget = time.Minute
	// HostWakeRunBudget is WakeRunBudget for a tenant of a multi-tenant host,
	// whose jobs share one serial pass (internal/host/scheduler.go).
	HostWakeRunBudget = 10 * time.Second
	// wakeStartMargin: no wake starts with less than this left of the budget.
	wakeStartMargin = 3 * time.Second
	// WakeRunRetry is the pause before the next run when wakes are still due,
	// such as one queued while a run was busy.
	WakeRunRetry = time.Second
)

// SetWake installs what queueing a wake calls: the tenant's jobs signal.
func (a *Apple) SetWake(fn func()) { a.wake = fn }

func (a *Apple) signal() {
	if a.wake != nil {
		a.wake()
	}
}

// Observe is a sync observer: it queues a refresh for the devices whose
// reminders the committed changes touch. It runs inside the request that made
// the changes, so it looks up only what they name, and does nothing while the
// owner's switch is off or no iPhone is registered. Errors are returned for
// the caller to log.
func (a *Apple) Observe(ctx context.Context, changes []opsync.Change) error {
	if !a.on(ctx) || !slices.ContainsFunc(changes, touchesReminders) {
		return nil
	}
	// The changes are committed: a caller that went away changes nothing.
	ctx = context.WithoutCancel(ctx)
	users, err := store.AppendRows(ctx, a.db, nil, scanID,
		`SELECT DISTINCT user_id FROM apple_devices WHERE pending_refresh_at IS NULL`+liveSession, a.now().UnixMilli())
	if err != nil {
		return fmt.Errorf("devices to refresh: %w", err)
	}
	seen, err := a.visible(ctx, users, changes)
	if err != nil {
		return err
	}
	queued := false
	for uid, list := range seen {
		hit, skip, err := a.touched(ctx, uid, list)
		if err != nil {
			return err
		}
		if !hit {
			continue
		}
		if _, err := a.db.ExecContext(ctx, `UPDATE apple_devices SET pending_refresh_at = MAX(?, COALESCE(last_refresh_at, 0) + ?,
				COALESCE((SELECT refresh_held FROM apple_device_wakes w WHERE w.registration_id = apple_devices.id), 0))
			WHERE user_id = ? AND device_id <> ? AND pending_refresh_at IS NULL`,
			a.now().Add(refreshSettle).UnixMilli(), RefreshEvery.Milliseconds(), uid, skip); err != nil {
			return fmt.Errorf("queue refresh: %w", err)
		}
		queued = true
	}
	if queued {
		a.signal()
	}
	return nil
}

func scanID(row store.Scanner) (id string, err error) { return id, row.Scan(&id) }

// touchesReminders reports whether a change can matter to a phone's schedule:
// a task's, or a reminder's other than the server noting its delivery.
func touchesReminders(c opsync.Change) bool {
	switch c.Entity {
	case "task":
		return true
	case "reminder":
		_, delivered := c.Fields["delivered_at"]
		return len(c.Fields) > 1 || !delivered
	}
	return false
}

// visible sorts the changes by who of users may see them: the owner of a
// personal scope, the members of a project. Ids are chosen by clients, so a
// change elsewhere to an entity of the same id is nobody else's news.
func (a *Apple) visible(ctx context.Context, users []string, changes []opsync.Change) (map[string][]opsync.Change, error) {
	out := map[string][]opsync.Change{}
	if len(users) == 0 {
		return out, nil
	}
	members := map[string][]string{} // by project scope
	for _, c := range changes {
		if !touchesReminders(c) {
			continue
		}
		pid, shared := strings.CutPrefix(c.ScopeID, opsync.ProjectScope(""))
		if !shared {
			for _, uid := range users {
				if c.ScopeID == opsync.PersonalScope(uid) {
					out[uid] = append(out[uid], c)
				}
			}
			continue
		}
		list, known := members[c.ScopeID]
		if !known {
			var err error
			if list, err = store.AppendRows(ctx, a.db, nil, scanID, `SELECT user_id FROM project_members WHERE project_id = ?`, pid); err != nil {
				return nil, fmt.Errorf("project members: %w", err)
			}
			members[c.ScopeID] = list
		}
		for _, uid := range list {
			if slices.Contains(users, uid) {
				out[uid] = append(out[uid], c)
			}
		}
	}
	return out, nil
}

// visibleScopes is the SQL list of a user's scopes; it takes the personal
// scope and the user's id.
const visibleScopes = `(SELECT ? UNION ALL SELECT 'project:' || project_id FROM project_members WHERE user_id = ?)`

// remindersQuery lists a personal scope's reminders that are named by id or
// remind of one of the tasks, with what decides whether a phone may have
// scheduled them. Every lookup is by key or by the index on task_id.
const remindersQuery = `
WITH ids(id) AS (
  SELECT value FROM json_each(?)
  UNION
  SELECT entity_id FROM scope_fields INDEXED BY scope_fields_task_ref
  WHERE entity = 'reminder' AND field = 'task_id' AND value IN (SELECT json_quote(value) FROM json_each(?)) AND scope_id = ?
), f(id, task, fire, kind, minutes, deleted) AS (
  SELECT id, ` + reminderField + `'task_id'), ` + reminderField + `'fire_at'), ` + reminderField + `'kind'),
    ` + reminderField + `'repeat_minutes'), ` + reminderField + `'deleted_at')
  FROM ids
)
SELECT id, COALESCE(task, ''), CAST(fire AS REAL), COALESCE(kind, ''), deleted IS NOT NULL,
  minutes IS NOT NULL OR EXISTS (SELECT 1 FROM scope_fields r WHERE r.entity = 'task' AND r.entity_id = task AND r.field = 'recurrence'
    AND r.value NOT IN ('null', '""') AND r.scope_id IN ` + visibleScopes + `)
FROM f`

const reminderField = `(SELECT json_extract(x.value, '$') FROM scope_fields x WHERE x.scope_id = ? AND x.entity = 'reminder' AND x.entity_id = ids.id AND x.field = `

// phoneReminder is a reminder as far as a phone's schedule goes.
type phoneReminder struct {
	id, task, kind   string
	fire             sql.NullFloat64
	deleted, repeats bool
}

// touched reports whether changes, all visible to uid, concern a reminder that
// uid's phones may have scheduled, and the device to skip: the one of uid's
// that made every such change has them already.
func (a *Apple) touched(ctx context.Context, uid string, changes []opsync.Change) (hit bool, skip string, err error) {
	personal := opsync.PersonalScope(uid)
	reminderIDs, taskIDs := []string{}, []string{}
	for _, c := range changes {
		if c.Entity == "task" {
			taskIDs = append(taskIDs, c.EntityID)
		} else if c.ScopeID == personal {
			reminderIDs = append(reminderIDs, c.EntityID)
		}
	}
	rows, err := store.AppendRows(ctx, a.db, nil, func(s store.Scanner) (r phoneReminder, err error) {
		return r, s.Scan(&r.id, &r.task, &r.fire, &r.kind, &r.deleted, &r.repeats)
	}, remindersQuery, string(opsync.JSONOf(reminderIDs)), string(opsync.JSONOf(taskIDs)), personal,
		personal, personal, personal, personal, personal, personal, uid)
	if err != nil {
		return false, "", fmt.Errorf("reminders of the changes: %w", err)
	}
	byID, byTask := map[string]phoneReminder{}, map[string][]phoneReminder{}
	for _, r := range rows {
		byID[r.id] = r
		if !r.deleted {
			byTask[r.task] = append(byTask[r.task], r)
		}
	}
	now := a.now()
	from, to := float64(now.UnixMilli()), float64(now.Add(refreshAhead).UnixMilli())
	scheduled := func(r phoneReminder, repeated bool) bool {
		return r.fire.Valid && r.kind != "arrive" && r.kind != "leave" && r.fire.Float64 <= to && (r.fire.Float64 >= from || r.repeats || repeated)
	}
	// was reports that a field had a value before the change: a repeat that
	// ended, which the phone still has.
	was := func(c opsync.Change, field string) bool {
		f, ok := c.Fields[field]
		return ok && !opsync.IsNull(f.From) && string(f.From) != `""`
	}
	first := true
	for _, c := range changes {
		concerns := false
		if c.Entity == "task" {
			repeated := was(c, "recurrence")
			concerns = slices.ContainsFunc(byTask[c.EntityID], func(r phoneReminder) bool { return scheduled(r, repeated) })
		} else if c.ScopeID == personal {
			concerns = scheduled(byID[c.EntityID], was(c, "repeat_minutes"))
			// Moved out of the window, or its time removed: the phone still has it.
			if was(c, "fire_at") {
				at := opsync.NumberOf(c.Fields["fire_at"].From)
				concerns = concerns || (at >= from && at <= to)
			}
		}
		if !concerns {
			continue
		}
		// Device names are chosen by clients: only uid's own changes can come
		// from a device of uid's.
		origin := ""
		if c.UserID == uid {
			origin = c.Origin
		}
		if first {
			hit, first, skip = true, false, origin
		} else if skip != origin {
			skip = ""
		}
	}
	return hit, skip, nil
}

// ReminderDue is a reminder hook (Service.AddReminderHook): it queues a due
// wake for the user's devices whose schedule may miss this firing. Firings of
// one minute share a wake, and a firing handed over again queues nothing.
func (a *Apple) ReminderDue(ctx context.Context, r DueReminder) error {
	if !a.on(ctx) || a.now().Sub(time.UnixMilli(r.FireAt)) > dueRetryWindow {
		return nil
	}
	devices, err := a.Devices(ctx, r.UserID)
	if err != nil {
		return err
	}
	queued := false
	for _, d := range devices {
		if d.LastDueAt/60_000 >= r.FireAt/60_000 {
			continue
		}
		stale, err := a.mayMiss(ctx, d, r)
		if err != nil {
			return err
		}
		if !stale {
			continue
		}
		if err := a.queueDue(ctx, d.ID, r.FireAt); err != nil {
			return err
		}
		queued = true
	}
	if queued {
		a.signal()
	}
	return nil
}

// queueDue makes d's next due wake cover the firing at fireAt.
func (a *Apple) queueDue(ctx context.Context, id string, fireAt int64) error {
	tx, err := a.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback() }()
	if _, err := tx.ExecContext(ctx, `UPDATE apple_devices SET last_due_at = ? WHERE id = ?`, fireAt, id); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE apple_device_wakes SET pending_due_at = ? WHERE registration_id = ?`, fireAt, id); err != nil {
		return err
	}
	return tx.Commit()
}

// mayMiss reports whether d's own schedule may lack the firing: it lies after
// the time the schedule reaches, or the reminder changed, or its task or a
// project above it did in a way that brings reminders back (restored, reopened,
// unarchived, moved), after the op the schedule reflects. The device's own
// changes and the server noting a delivery do not count.
func (a *Apple) mayMiss(ctx context.Context, d *AppleDevice, r DueReminder) (bool, error) {
	if r.FireAt > d.ScheduledUntil {
		return true, nil
	}
	var stale bool
	personal := opsync.PersonalScope(d.UserID)
	err := a.db.QueryRowContext(ctx, `WITH RECURSIVE mine(scope) AS `+visibleScopes+`,
		above(id) AS (
			SELECT json_extract(f.value, '$') FROM scope_fields f WHERE f.entity = 'task' AND f.entity_id = ? AND f.field = 'project_id'
				AND f.value <> 'null' AND f.scope_id IN (SELECT scope FROM mine)
			UNION
			SELECT json_extract(f.value, '$') FROM above JOIN scope_fields f ON f.entity = 'project' AND f.entity_id = above.id
				AND f.field = 'parent_id' AND f.value <> 'null' AND f.scope_id IN (SELECT scope FROM mine)
		),
		changed(id, entity) AS (SELECT ?, 'task' UNION ALL SELECT id, 'project' FROM above)
		SELECT EXISTS (SELECT 1 FROM ops WHERE entity_id = ? AND entity = 'reminder' AND field <> 'delivered_at'
			AND user_id = ? AND device <> ? AND seq > ?)
		OR EXISTS (SELECT 1 FROM changed c JOIN ops o ON o.entity_id = c.id AND o.entity = c.entity
			AND o.field IN ('completed_at', 'deleted_at', 'project_id', 'archived', 'parent_id')
			JOIN op_scopes s ON s.seq = o.seq
			WHERE NOT (o.user_id = ? AND o.device = ?) AND o.seq > ? AND s.scope_id IN (SELECT scope FROM mine))`,
		personal, d.UserID, r.TaskID, r.TaskID,
		r.ID, d.UserID, d.DeviceID, d.ScheduleCursor,
		d.UserID, d.DeviceID, d.ScheduleCursor).Scan(&stale)
	return stale, err
}

// pendingWakes selects registrations with a wake to send: a live session, and
// a handle their relay has not refused.
const pendingWakes = ` WHERE COALESCE(w.renew, 0) = 0 AND (pending_refresh_at IS NOT NULL OR w.pending_due_at IS NOT NULL OR n.pending_notice_at IS NOT NULL)` + liveSession

// NextWake is when the next queued wake goes out; ok is false for none, and
// always while the owner's switch is off.
func (a *Apple) NextWake(ctx context.Context) (time.Time, bool, error) {
	if !a.on(ctx) {
		return time.Time{}, false, nil
	}
	list, err := a.waiting(ctx)
	if err != nil {
		return time.Time{}, false, err
	}
	var at int64
	for _, d := range list {
		if t := d.nextWake(); at == 0 || t < at {
			at = t
		}
	}
	return time.UnixMilli(max(at, a.pausedUntil.Load())), at != 0, nil
}

func (a *Apple) waiting(ctx context.Context) ([]*AppleDevice, error) {
	list, err := store.AppendRows(ctx, a.db, nil, scanApple, `SELECT `+appleColumns+appleFrom+pendingWakes, a.now().UnixMilli())
	if err != nil {
		return nil, fmt.Errorf("waiting wakes: %w", err)
	}
	return list, nil
}

// dueAt is when d's queued due wake goes out; ok is false for none.
func (d *AppleDevice) dueAt() (at int64, ok bool) {
	if d.PendingDueAt == nil {
		return 0, false
	}
	return max(*d.PendingDueAt, d.DueAfter, d.DueHeld), true
}

// noticeAt is when d's queued notice wake goes out; ok is false for none.
func (d *AppleDevice) noticeAt() (at int64, ok bool) {
	if d.PendingNoticeAt == nil {
		return 0, false
	}
	return max(*d.PendingNoticeAt, d.NoticeAfter, d.NoticeHeld), true
}

// nextWake is the earliest of d's queued wakes, 0 for none.
func (d *AppleDevice) nextWake() int64 {
	at, ok := d.dueAt()
	if d.PendingRefreshAt != nil && (!ok || *d.PendingRefreshAt < at) {
		at, ok = *d.PendingRefreshAt, true
	}
	if n, has := d.noticeAt(); has && (!ok || n < at) {
		at = n
	}
	return at
}

// SendWakes sends the queued wakes that are due, wakeWorkers devices at a time
// and the reminders before the refreshes, and returns the errors to log. It
// stops after its budget, or when the relay cannot be reached; what is left is
// due on the next run.
func (a *Apple) SendWakes(ctx context.Context) error {
	if !a.on(ctx) {
		return nil
	}
	list, err := a.waiting(ctx)
	if err != nil {
		return err
	}
	now := a.now().UnixMilli()
	list = slices.DeleteFunc(list, func(d *AppleDevice) bool { return d.nextWake() > now })
	a.order(list)
	ctx, cancel := context.WithTimeout(ctx, cmp.Or(a.RunLimit, WakeRunBudget))
	defer cancel()
	var (
		mu   gosync.Mutex
		errs error
		wg   gosync.WaitGroup
	)
	work := make(chan string)
	for range min(wakeWorkers, len(list)) {
		wg.Go(func() {
			for id := range work {
				if !a.maySend(ctx) {
					continue
				}
				if err := a.sendQueued(ctx, id); err != nil {
					mu.Lock()
					errs = errors.Join(errs, err)
					mu.Unlock()
				}
			}
		})
	}
	for _, d := range list {
		work <- d.ID
	}
	close(work)
	wg.Wait()
	return errs
}

// order puts the devices with a reminder due now first, then the longest waiting.
func (a *Apple) order(list []*AppleDevice) {
	now := a.now().UnixMilli()
	rank := func(d *AppleDevice) int {
		if at, ok := d.dueAt(); ok && at <= now {
			return 0
		}
		return 1
	}
	slices.SortFunc(list, func(x, y *AppleDevice) int {
		return cmp.Or(cmp.Compare(rank(x), rank(y)), cmp.Compare(x.nextWake(), y.nextWake()))
	})
}

// maySend reports whether another wake may start in this run.
func (a *Apple) maySend(ctx context.Context) bool {
	end, ok := ctx.Deadline()
	return ctx.Err() == nil && (!ok || time.Until(end) >= wakeStartMargin) && a.pausedUntil.Load() <= a.now().UnixMilli()
}

// sendQueued sends a registration's due wake, then its notice, then its refresh. The row is read
// again first: since the run began the user may have signed out, or a later
// firing or a schedule report may have changed the queue.
func (a *Apple) sendQueued(ctx context.Context, id string) error {
	now := a.now().UnixMilli()
	d, err := scanApple(a.db.QueryRowContext(ctx, `SELECT `+appleColumns+appleFrom+pendingWakes+` AND apple_devices.id = ?`, now, id))
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		return err
	}
	if at, ok := d.dueAt(); ok && at <= now {
		if gone, err := a.sendDue(ctx, d); err != nil || gone {
			return err
		}
	}
	if at, ok := d.noticeAt(); ok && at <= now && a.maySend(ctx) {
		if gone, err := a.sendNotice(ctx, d); err != nil || gone {
			return err
		}
	}
	if d.PendingRefreshAt != nil && *d.PendingRefreshAt <= now && a.maySend(ctx) {
		return a.sendRefresh(ctx, d)
	}
	return nil
}

// sendDue sends d's queued due wake. It is tried until dueRetryWindow after
// the reminder's time, obeys the relay's Retry-After, and stays under the
// relay's caps without asking it. gone reports that d can be sent nothing more.
func (a *Apple) sendDue(ctx context.Context, d *AppleDevice) (gone bool, err error) {
	fireAt := *d.PendingDueAt
	deadline := time.UnixMilli(fireAt).Add(dueRetryWindow)
	now := a.now()
	if now.After(deadline) {
		return false, a.settleDue(ctx, d, fireAt)
	}
	// later tries again at t, or gives up when that is too late.
	later := func(t time.Time) error {
		if t.After(deadline) {
			return a.settleDue(ctx, d, fireAt)
		}
		_, err := a.db.ExecContext(context.WithoutCancel(ctx), `UPDATE apple_device_wakes SET due_after = ? WHERE registration_id = ?`, t.UnixMilli(), d.ID)
		return err
	}
	if free := dueFree(d.DueSent, now); free.After(now) {
		return false, later(free)
	}
	res, after, werr := a.Wake(ctx, d, pushrelay.KindDue)
	switch res {
	case WakeSent:
		// The phone asks for everything due around now, so this wake covers a
		// later firing queued while it was on its way.
		return false, errors.Join(werr, a.countDue(ctx, d), a.settleDue(ctx, d, max(fireAt, a.now().UnixMilli())))
	case WakeGone:
		return true, werr
	case WakeRenew:
		return true, errors.Join(werr, a.settleDue(ctx, d, fireAt))
	case WakeLimited:
		until := a.now().Add(after)
		return false, errors.Join(werr, a.hold(ctx, d, holdDue, until), later(until))
	}
	return false, errors.Join(werr, later(now.Add(dueRetryPause)))
}

// holdDue and holdRefresh keep the relay's Retry-After for that kind of wake,
// whatever is queued meanwhile.
const (
	holdDue     = `UPDATE apple_device_wakes SET due_held = ? WHERE registration_id = ?`
	holdRefresh = `UPDATE apple_device_wakes SET refresh_held = ? WHERE registration_id = ?`
)

func (a *Apple) hold(ctx context.Context, d *AppleDevice, query string, until time.Time) error {
	_, err := a.db.ExecContext(context.WithoutCancel(ctx), query, until.UnixMilli(), d.ID)
	return err
}

// settleDue takes the due wakes for firings up to through off the queue.
func (a *Apple) settleDue(ctx context.Context, d *AppleDevice, through int64) error {
	_, err := a.db.ExecContext(context.WithoutCancel(ctx), `UPDATE apple_device_wakes SET pending_due_at = NULL, due_after = 0
		WHERE registration_id = ? AND pending_due_at <= ?`, d.ID, through)
	return err
}

// countDue notes a due wake sent now, keeping those of the last day.
func (a *Apple) countDue(ctx context.Context, d *AppleDevice) error {
	now := a.now()
	day := now.Add(-24 * time.Hour).UnixMilli()
	d.DueSent = append(slices.DeleteFunc(d.DueSent, func(t int64) bool { return t <= day }), now.UnixMilli())
	raw, err := json.Marshal(d.DueSent)
	if err != nil {
		return err
	}
	_, err = a.db.ExecContext(context.WithoutCancel(ctx), `UPDATE apple_device_wakes SET due_sent = ? WHERE registration_id = ?`, string(raw), d.ID)
	return err
}

// dueFree is when one more due wake stays under the relay's caps for a device:
// now, or once the oldest one that counts is an hour or a day old.
func dueFree(sent []int64, now time.Time) time.Time {
	return capFree(sent, now, pushrelay.DuePerDeviceHour, pushrelay.DuePerDeviceDay)
}

// capFree is when one more wake stays under an hourly and a daily cap.
func capFree(sent []int64, now time.Time, perHour, perDay int) time.Time {
	free := now
	for _, limit := range []struct {
		n    int
		span time.Duration
	}{{perHour, time.Hour}, {perDay, 24 * time.Hour}} {
		if len(sent) < limit.n {
			continue
		}
		if t := time.UnixMilli(sent[len(sent)-limit.n]).Add(limit.span); t.After(free) {
			free = t
		}
	}
	return free
}

// sendRefresh sends d's queued refresh. One the relay did not take is not
// tried again, and counts for the spacing, since it may have arrived: the next
// change queues another, and a due wake covers the reminder at its time. Over a
// limit it waits the relay's Retry-After.
func (a *Apple) sendRefresh(ctx context.Context, d *AppleDevice) error {
	// Taken off the queue first, so a change committed while this one is on its
	// way queues the next.
	claim, err := a.db.ExecContext(ctx, `UPDATE apple_devices SET pending_refresh_at = NULL, last_refresh_at = ? WHERE id = ? AND pending_refresh_at = ?`,
		a.now().UnixMilli(), d.ID, *d.PendingRefreshAt)
	if err != nil {
		return err
	}
	if n, err := claim.RowsAffected(); err != nil || n == 0 {
		return err // removed, or up to date, since it was read
	}
	res, after, werr := a.Wake(ctx, d, pushrelay.KindRefresh)
	if res != WakeLimited {
		return werr
	}
	until := a.now().Add(after)
	_, err = a.db.ExecContext(context.WithoutCancel(ctx), `UPDATE apple_devices SET pending_refresh_at = ? WHERE id = ?`, until.UnixMilli(), d.ID)
	return errors.Join(werr, err, a.hold(ctx, d, holdRefresh, until))
}

// TestDue sends one due wake to d now, under the same caps (the push test
// route): the phone shows what is due, or the generic text.
func (a *Apple) TestDue(ctx context.Context, d *AppleDevice) (WakeResult, error) {
	if d.Renew {
		return WakeRenew, nil
	}
	// Once sent it counts, also when the caller leaves; relayTimeout bounds it.
	ctx = context.WithoutCancel(ctx)
	if now := a.now(); d.DueHeld > now.UnixMilli() || dueFree(d.DueSent, now).After(now) {
		return WakeLimited, nil
	}
	res, after, err := a.Wake(ctx, d, pushrelay.KindDue)
	switch res {
	case WakeSent:
		err = errors.Join(err, a.countDue(ctx, d))
	case WakeLimited:
		err = errors.Join(err, a.hold(ctx, d, holdDue, a.now().Add(after)))
	}
	return res, err
}

// Outcome is the result's name in the push test route's answer.
func (r WakeResult) Outcome() string {
	return [...]string{WakeSent: "sent", WakeGone: "gone", WakeLimited: "limited", WakeFailed: "failed", WakeRenew: "renew", WakeUnknownKind: "unknown-kind"}[r]
}
