package push

import (
	"context"
	"encoding/json"
	"strings"
	gosync "sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/notify"
	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// Assignment and status pushes (OpenSpec change assignee-notifications, design
// D3), and the other push categories (push-categories D4): the service is a
// notify sink that pushes "Kim assigned you a task", "Kim mentioned you" and
// the like to the recipient's devices that turned the category on. Sinks must
// not block the sync, so each event's sends run in the background, to all of
// the recipient's devices at once; at most notifySenders events are in flight
// and one that finds them all busy is dropped. A failed send is not retried
// (best effort, as the bell's events).

const (
	notifySenders = 32
	notifyTimeout = 15 * time.Second
	// statusCooldown is how long a task's status pushes to one recipient
	// pause after one was sent, so toggling a task done and open again and
	// again does not flood the senders.
	statusCooldown = 5 * time.Minute
	// cooldownCap bounds the cooldown table; older entries are dropped first.
	cooldownCap = 10_000
)

// statusCooldowns remembers when each (task, recipient) last got a status push.
type statusCooldowns struct {
	mu   gosync.Mutex
	last map[string]time.Time
}

// allow reports whether a status push for key may go now, and if so records it.
func (c *statusCooldowns) allow(key string, now time.Time) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.last == nil {
		c.last = map[string]time.Time{}
	}
	if t, ok := c.last[key]; ok && now.Sub(t) < statusCooldown {
		return false
	}
	if len(c.last) >= cooldownCap {
		for k, t := range c.last {
			if now.Sub(t) >= statusCooldown {
				delete(c.last, k)
			}
		}
		if len(c.last) >= cooldownCap {
			c.last = map[string]time.Time{}
		}
	}
	c.last[key] = now
	return true
}

// TaskPayload is the JSON pushed for every category but Reminders: Type and
// Category name the category (push-categories D1). Title (the task's, or a
// routine's name) and Text (a routine notice's text) are present only when the
// device opted in to titles and they are readable; the description, a
// comment or a mention's excerpt never is.
type TaskPayload struct {
	Type      string `json:"type"`
	Category  string `json:"category"`
	TaskID    string `json:"taskId,omitempty"`
	ActorName string `json:"actorName,omitempty"`
	Completed *bool  `json:"completed,omitempty"` // status, and a guest's completion on a task page
	RuleID    string `json:"ruleId,omitempty"`    // routine only
	Title     string `json:"title,omitempty"`
	Text      string `json:"text,omitempty"` // routine only
}

// content is what a push may carry under "include task titles".
type content struct{ title, text string }

func taskPayload(category, taskID, actor string) TaskPayload {
	return TaskPayload{Type: category, Category: category, TaskID: taskID, ActorName: actor}
}

// Assigned implements notify.Sink. A rotating task's turn passing is not an
// assignment by its author and is not pushed; the bell and channels say "It's
// your turn".
func (s *Service) Assigned(ctx context.Context, e notify.Assigned) {
	if e.Turn {
		return
	}
	s.notifyTask(ctx, e.AssigneeID, taskPayload(CategoryAssigned, e.TaskID, e.ActorName), content{title: e.TaskTitle})
}

// StatusChanged implements notify.StatusSink. A task's status pushes to one
// recipient pause for statusCooldown after one is sent.
func (s *Service) StatusChanged(ctx context.Context, e notify.StatusChanged) {
	if !s.cooldowns.allow(e.TaskID+"\x00"+e.AssigneeID, s.now()) {
		return
	}
	p := taskPayload(CategoryStatus, e.TaskID, e.ActorName)
	completed := e.Completed
	p.Completed = &completed
	s.notifyTask(ctx, e.AssigneeID, p, content{title: e.TaskTitle})
}

// Mentioned implements notify.MentionSink (push-categories D4).
func (s *Service) Mentioned(ctx context.Context, e notify.Mentioned) {
	s.notifyTask(ctx, e.RecipientID, taskPayload(CategoryMentioned, e.TaskID, e.ActorName), content{title: e.TaskTitle})
}

// Unblocked implements notify.UnblockedSink.
func (s *Service) Unblocked(ctx context.Context, e notify.Unblocked) {
	s.notifyTask(ctx, e.AssigneeID, taskPayload(CategoryUnblocked, e.TaskID, e.ActorName), content{title: e.TaskTitle})
}

// PageActivity implements notify.PageSink: a guest's reply, or completion, on
// one of the user's task pages. On an encrypted task neither the title nor
// the guest's name leaves the server.
func (s *Service) PageActivity(ctx context.Context, e notify.PageEvent) {
	guest, title := e.GuestName, e.TaskTitle
	if e.Encrypted {
		guest, title = "", ""
	}
	p := taskPayload(CategoryPage, e.TaskID, guest)
	if e.Kind == notify.KindPageCompleted {
		completed := e.Completed
		p.Completed = &completed
	}
	s.notifyTask(ctx, e.PublisherID, p, content{title: title})
}

// RoutineNotice implements notify.RoutineSink: a routine's Notify me step.
func (s *Service) RoutineNotice(ctx context.Context, n notify.RoutineNotice) {
	p := taskPayload(CategoryRoutine, n.TaskID, "")
	p.RuleID = n.RuleID
	s.notifyTask(ctx, n.UserID, p, content{title: n.RuleName, text: n.Text})
}

func (s *Service) notifyTask(ctx context.Context, uid string, p TaskPayload, c content) {
	if uid == "" {
		return
	}
	p.ActorName = actorName(p.ActorName)
	select {
	case s.senders <- struct{}{}:
	default:
		s.log.Warn("push: notification dropped, senders busy", "type", p.Type)
		return
	}
	ctx = context.WithoutCancel(ctx)
	s.inflight.Go(func() {
		defer func() { <-s.senders }()
		ctx, cancel := context.WithTimeout(ctx, notifyTimeout)
		defer cancel()
		s.sendTask(ctx, uid, p, c)
	})
}

// readable reports whether text may leave the server: not empty, not
// ciphertext, not the placeholder of an encrypted value.
func readable(text string) bool {
	return text != "" && text != e2ee.Placeholder && !e2ee.IsCiphertext(text)
}

// sendTask pushes p to every enabled subscription of uid that takes its
// category, unless the user is away.
func (s *Service) sendTask(ctx context.Context, uid string, p TaskPayload, c content) {
	now := s.now()
	subs, err := s.ListByUser(ctx, uid)
	if err != nil {
		s.log.Warn("push: list subscriptions", "err", err)
		return
	}
	var targets []*Subscription
	for _, sub := range subs {
		if sub.Notify.Wants(p.Category) && !sub.Disabled(now) {
			targets = append(targets, sub)
		}
	}
	if len(targets) == 0 {
		return
	}
	if quiet, err := s.awayQuiet(ctx, uid, now); err != nil || quiet {
		return
	}
	topic := topicFor(p.TaskID)
	if p.TaskID == "" {
		topic = topicFor(p.RuleID)
	}
	var wg gosync.WaitGroup
	for _, sub := range targets {
		q := p
		if sub.IncludeContent {
			if readable(c.title) {
				q.Title = textutil.TruncateEllipsis(c.title, 200)
			}
			if readable(c.text) {
				q.Text = textutil.TruncateEllipsis(c.text, 200)
			}
		}
		b, _ := json.Marshal(q)
		wg.Add(1)
		go func(sub *Subscription) {
			defer wg.Done()
			if res, err := s.Send(ctx, sub, b, topic); res == Failed {
				s.log.Warn("push send failed", "subscription", sub.ID, "err", err)
			}
		}(sub)
	}
	wg.Wait()
}

// actorName is the name a push may carry: a person's name, never their email
// address (the server falls back to the address for an account without a
// name); "" lets the device say "Someone".
func actorName(name string) string {
	if strings.Contains(name, "@") {
		return ""
	}
	return name
}
