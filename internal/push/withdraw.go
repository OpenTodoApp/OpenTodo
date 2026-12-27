package push

import (
	"context"
	"encoding/json"
	"net/url"
	"strings"
	gosync "sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/notify"
	"github.com/OpenTodoApp/opentodo/internal/store"
)

// Withdrawing a reminder's notification (OpenSpec change
// withdraw-reminder-pushes): once a task is completed, on any device and by
// anyone, the devices that were pushed one of its reminders are sent
// {type:"withdraw", taskId, seriesId?}; the service worker closes the
// notifications it shows for that task. The message carries ids only, and goes
// to the same subscriptions the reminder went to.

// WithdrawPayload is the JSON pushed to withdraw a completed task's reminder
// notifications. SeriesID is set when the completion is an occurrence record
// of a repeating task, whose reminders (and their notifications) name the series.
type WithdrawPayload struct {
	Type     string `json:"type"` // "withdraw"
	TaskID   string `json:"taskId"`
	SeriesID string `json:"seriesId,omitempty"`
}

// withdrawWindow is how long after its delivery a reminder's notification is
// still withdrawn: an older one has almost always been seen or cleared, and a
// push that closes nothing is wasted.
const withdrawWindow = 7 * 24 * time.Hour

// withdrawQuery lists, per personal scope, the reminders on a task that are not
// deleted, not location reminders, and were delivered at or after a time. A
// repeating task's series reminders are re-armed in the batch that completes an
// occurrence (delivered_at back to null), so for those delivery is not asked:
// anyRepeat is 1.
const withdrawQuery = `
SELECT DISTINCT r.scope_id, r.entity_id FROM scope_fields r
WHERE r.entity = 'reminder' AND r.field = 'task_id' AND r.value = ? AND r.scope_id LIKE 'user:%'
  AND NOT EXISTS (SELECT 1 FROM scope_fields x WHERE x.scope_id = r.scope_id AND x.entity = 'reminder' AND x.entity_id = r.entity_id
      AND x.field = 'deleted_at' AND x.value <> 'null')
  AND NOT EXISTS (SELECT 1 FROM scope_fields x WHERE x.scope_id = r.scope_id AND x.entity = 'reminder' AND x.entity_id = r.entity_id
      AND x.field = 'kind' AND x.value IN ('"arrive"', '"leave"'))
  AND (? = 1 OR EXISTS (SELECT 1 FROM scope_fields x WHERE x.scope_id = r.scope_id AND x.entity = 'reminder' AND x.entity_id = r.entity_id
      AND x.field = 'delivered_at' AND x.value <> 'null' AND CAST(x.value AS REAL) >= ?))
ORDER BY r.scope_id, r.entity_id`

// TaskCompleted implements notify.CompletedSink: it withdraws the completed
// task's reminder notifications from every device that may show one. The
// sends run in the background like the other notify pushes.
func (s *Service) TaskCompleted(ctx context.Context, e notify.Completed) {
	if e.TaskID == "" {
		return
	}
	select {
	case s.senders <- struct{}{}:
	default:
		s.log.Warn("push: withdrawal dropped, senders busy")
		return
	}
	ctx = context.WithoutCancel(ctx)
	s.inflight.Go(func() {
		defer func() { <-s.senders }()
		ctx, cancel := context.WithTimeout(ctx, notifyTimeout)
		defer cancel()
		s.withdraw(ctx, e)
	})
}

// withdraw finds the users with a reminder notification for e and pushes the
// withdrawal to their devices that take reminders.
func (s *Service) withdraw(ctx context.Context, e notify.Completed) {
	since := s.now().Add(-withdrawWindow).UnixMilli()
	reminders := map[string][]string{} // user -> reminder ids
	var users []string
	look := func(taskID string, repeat bool) {
		id, _ := json.Marshal(taskID)
		anyRepeat := 0
		if repeat {
			anyRepeat = 1
		}
		type row struct{ user, reminder string }
		rows, err := store.AppendRows(ctx, s.db, nil, func(r store.Scanner) (x row, err error) {
			var scope string
			err = r.Scan(&scope, &x.reminder)
			x.user = strings.TrimPrefix(scope, "user:")
			return x, err
		}, withdrawQuery, string(id), anyRepeat, since)
		if err != nil {
			s.log.Warn("push: reminders to withdraw", "err", err)
			return
		}
		for _, r := range rows {
			if _, ok := reminders[r.user]; !ok {
				users = append(users, r.user)
			}
			reminders[r.user] = append(reminders[r.user], r.reminder)
		}
	}
	look(e.TaskID, false)
	if e.SeriesID != "" {
		look(e.SeriesID, true)
	}
	if len(users) == 0 {
		return
	}
	b, _ := json.Marshal(WithdrawPayload{Type: "withdraw", TaskID: e.TaskID, SeriesID: e.SeriesID})
	var wg gosync.WaitGroup
	for _, uid := range users {
		// With one reminder the withdrawal takes its topic, so a reminder push
		// still waiting at the push service (the device is offline) is replaced
		// by it and never shown.
		topic := ""
		if ids := reminders[uid]; len(ids) == 1 {
			topic = topicFor(ids[0])
		}
		s.sendWithdrawal(ctx, &wg, uid, b, topic)
	}
	wg.Wait()
}

// sendWithdrawal pushes a withdrawal to the user's subscriptions that take
// reminders, skipping the push services that refuse silent pushes.
func (s *Service) sendWithdrawal(ctx context.Context, wg *gosync.WaitGroup, uid string, b []byte, topic string) {
	subs, err := s.ListByUser(ctx, uid)
	if err != nil {
		s.log.Warn("push: list subscriptions", "err", err)
		return
	}
	now := s.now()
	for _, sub := range subs {
		if sub.Disabled(now) || !sub.Notify.Reminder || silentRefused(sub.Endpoint) {
			continue
		}
		wg.Add(1)
		go func(sub *Subscription) {
			defer wg.Done()
			if res, err := s.Send(ctx, sub, b, topic); res == Failed {
				s.log.Warn("push send failed", "subscription", sub.ID, "err", err)
			}
		}(sub)
	}
}

// ReminderSettled implements notify.ReminderSettledSink (GitHub issue #3427): a
// reminder snoozed or dismissed on one device closes the notification it left
// on the owner's other devices, with the same withdrawal a completion sends.
func (s *Service) ReminderSettled(ctx context.Context, e notify.ReminderSettled) {
	if e.UserID == "" || e.TaskID == "" {
		return
	}
	select {
	case s.senders <- struct{}{}:
	default:
		s.log.Warn("push: withdrawal dropped, senders busy")
		return
	}
	ctx = context.WithoutCancel(ctx)
	s.inflight.Go(func() {
		defer func() { <-s.senders }()
		ctx, cancel := context.WithTimeout(ctx, notifyTimeout)
		defer cancel()
		b, _ := json.Marshal(WithdrawPayload{Type: "withdraw", TaskID: e.TaskID})
		var wg gosync.WaitGroup
		s.sendWithdrawal(ctx, &wg, e.UserID, b, "")
		wg.Wait()
	})
}

// silentRefused reports a push service whose browser revokes a subscription
// after pushes that show no notification (Safari's): a withdrawal shows none,
// so those devices keep their notification rather than risk losing reminders.
func silentRefused(endpoint string) bool {
	u, err := url.Parse(endpoint)
	if err != nil {
		return false
	}
	h := strings.ToLower(u.Hostname())
	return h == "push.apple.com" || strings.HasSuffix(h, ".push.apple.com")
}
