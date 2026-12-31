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

// Pushes other than reminders (OpenSpec change assignee-notifications, design
// D3, and push-categories): the service is a notify sink that pushes "Kim
// assigned you a task", a mention, a task ready to start, a task page's guest
// activity, "Kim completed a task" and a routine's notice to the recipient's
// devices that opted in to that category. Sinks must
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

// TaskPayload is the JSON pushed for every category but reminders
// (push-categories D1): Type is the category. Title (and, for a routine
// notice, Text) is present only when the device opted in to titles, the
// account is not end-to-end encrypted and the value is readable.
type TaskPayload struct {
	Type      string `json:"type"` // assigned, mentioned, unblocked, page, status or routine
	TaskID    string `json:"taskId,omitempty"`
	ActorName string `json:"actorName"`
	Completed *bool  `json:"completed,omitempty"` // status, and a guest's completion on a task page
	Title     string `json:"title,omitempty"`     // the task's title; a routine notice's routine name
	// A routine notice: the routine and the run it opens, and the notice's text.
	RuleID string `json:"ruleId,omitempty"`
	RunID  string `json:"runId,omitempty"`
	Text   string `json:"text,omitempty"`
}

// content is what a push may carry with titles opted in.
type content struct{ title, text string }

// Assigned implements notify.Sink. A rotating task's turn passing is not an
// assignment by its author and is not pushed; the bell and channels say "It's
// your turn".
func (s *Service) Assigned(ctx context.Context, e notify.Assigned) {
	if e.Turn {
		return
	}
	s.notifyTask(ctx, e.AssigneeID, func(n Notify) bool { return n.Assigned },
		TaskPayload{Type: "assigned", TaskID: e.TaskID, ActorName: e.ActorName}, content{title: e.TaskTitle})
}

// StatusChanged implements notify.StatusSink. A task's status pushes to one
// recipient pause for statusCooldown after one is sent.
func (s *Service) StatusChanged(ctx context.Context, e notify.StatusChanged) {
	if !s.cooldowns.allow(e.TaskID+"\x00"+e.AssigneeID, s.now()) {
		return
	}
	completed := e.Completed
	s.notifyTask(ctx, e.AssigneeID, func(n Notify) bool { return n.Status },
		TaskPayload{Type: "status", TaskID: e.TaskID, ActorName: e.ActorName, Completed: &completed}, content{title: e.TaskTitle})
}

// Mentioned implements notify.MentionSink (push-categories D3). The comment's
// text is never pushed.
func (s *Service) Mentioned(ctx context.Context, e notify.Mentioned) {
	s.notifyTask(ctx, e.RecipientID, func(n Notify) bool { return n.Mentioned },
		TaskPayload{Type: "mentioned", TaskID: e.TaskID, ActorName: e.ActorName}, content{title: e.TaskTitle})
}

// Unblocked implements notify.UnblockedSink: a task assigned to the recipient
// is ready to start.
func (s *Service) Unblocked(ctx context.Context, e notify.Unblocked) {
	s.notifyTask(ctx, e.AssigneeID, func(n Notify) bool { return n.Unblocked },
		TaskPayload{Type: "unblocked", TaskID: e.TaskID, ActorName: e.ActorName}, content{title: e.TaskTitle})
}

// PageActivity implements notify.PageSink: a guest replied on, completed or
// reopened one of the recipient's task pages. The guest's name and reply are
// never pushed, and a page's pushes to its publisher pause for statusCooldown
// after one was sent, as a task's status pushes do.
func (s *Service) PageActivity(ctx context.Context, e notify.PageEvent) {
	if !s.cooldowns.allow("page\x00"+e.PageID+"\x00"+e.PublisherID, s.now()) {
		return
	}
	p := TaskPayload{Type: "page", TaskID: e.TaskID}
	if e.Kind == notify.KindPageCompleted {
		completed := e.Completed
		p.Completed = &completed
	}
	title := e.TaskTitle
	if e.Encrypted {
		title = ""
	}
	s.notifyTask(ctx, e.PublisherID, func(n Notify) bool { return n.Page }, p, content{title: title})
}

// RoutineNotice implements notify.RoutineSink: a routine's Notify me step.
func (s *Service) RoutineNotice(ctx context.Context, n notify.RoutineNotice) {
	s.notifyTask(ctx, n.UserID, func(n Notify) bool { return n.Routine },
		TaskPayload{Type: "routine", TaskID: n.TaskID, RuleID: n.RuleID, RunID: n.RunID}, content{title: n.RuleName, text: n.Text})
}

func (s *Service) notifyTask(ctx context.Context, uid string, wants func(Notify) bool, p TaskPayload, c content) {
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
		s.sendTask(ctx, uid, wants, p, c)
	})
}

// sendTask pushes p to every enabled subscription of uid that wants it, unless
// the user is away.
func (s *Service) sendTask(ctx context.Context, uid string, wants func(Notify) bool, p TaskPayload, c content) {
	s.sendToDevices(ctx, uid, wants, func(withContent bool) any {
		q := p
		if withContent {
			q.Title = readable(c.title)
			q.Text = readable(c.text)
		}
		return q
	}, topicFor(p.TaskID))
	s.keepNotice(ctx, uid, wants, p, c)
}

// keepNotice keeps the event for the user's iPhones that chose its kind
// (iphone-notices), unless the user is away. The texts are kept readable or
// not at all; the notices route leaves them out where titles are not allowed.
func (s *Service) keepNotice(ctx context.Context, uid string, wants func(Notify) bool, p TaskPayload, c content) {
	p.Title, p.Text = readable(c.title), readable(c.text)
	s.keepNoticePayload(ctx, uid, wants, p)
}

// keepNoticePayload keeps a payload whose texts are already readable or empty.
func (s *Service) keepNoticePayload(ctx context.Context, uid string, wants func(Notify) bool, p any) {
	if s.notices == nil {
		return
	}
	if quiet, err := s.awayQuiet(ctx, uid, s.now()); err != nil || quiet {
		return
	}
	if err := s.notices.Notice(ctx, uid, wants, p); err != nil {
		s.log.Warn("push: keep iPhone notice", "err", err)
	}
}

// sendToDevices pushes the payload build makes to every enabled subscription
// of uid that wants it, unless the user is away. build is told whether the
// device may get names and texts: it opted in to titles and the account is
// not end-to-end encrypted (push-categories D4).
func (s *Service) sendToDevices(ctx context.Context, uid string, wants func(Notify) bool, build func(withContent bool) any, topic string) {
	now := s.now()
	subs, err := s.ListByUser(ctx, uid)
	if err != nil {
		s.log.Warn("push: list subscriptions", "err", err)
		return
	}
	var targets []*Subscription
	for _, sub := range subs {
		if wants(sub.Notify) && !sub.Disabled(now) {
			targets = append(targets, sub)
		}
	}
	if len(targets) == 0 {
		return
	}
	if quiet, err := s.awayQuiet(ctx, uid, now); err != nil || quiet {
		return
	}
	// An encrypted account's names and texts never leave the server, even when
	// one reached it readable (push-categories D4).
	sealed, err := e2ee.NewStore(s.db).Enabled(ctx, uid)
	if err != nil {
		sealed = true
	}
	var wg gosync.WaitGroup
	for _, sub := range targets {
		b, _ := json.Marshal(build(sub.IncludeContent && !sealed))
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

// readable is s cut to what a push carries, or "" when it is ciphertext or
// the placeholder that stands for it.
func readable(s string) string {
	if s == "" || s == e2ee.Placeholder || e2ee.IsCiphertext(s) {
		return ""
	}
	return textutil.TruncateEllipsis(s, 200)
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
