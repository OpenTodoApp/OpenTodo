package push

import (
	"context"
	gosync "sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/notify"
)

// Shared list change pushes (OpenSpec change shared-list-alerts, design D5):
// the changes of one list for one person are gathered for listWindow from the
// first one and then pushed once. Pending windows live in memory only: a
// restart drops them, and the bell keeps the change (pushes are best effort).

const (
	// listWindow is how long a list's changes are gathered before the push.
	listWindow = 2 * time.Minute
	// maxPendingLists bounds the pending windows; a change that finds the
	// table full is not pushed (the bell has it).
	maxPendingLists = 10_000
	// maxListPushTasks bounds the task ids a push carries.
	maxListPushTasks = 5
)

// ListPayload is the JSON of a shared list change push. Title (the list's
// name) and Titles (of the first TaskIDs) are present only when the device
// opted in to titles, the account is not end-to-end encrypted and the values
// are readable.
type ListPayload struct {
	Type      string   `json:"type"` // "changes"
	ProjectID string   `json:"projectId"`
	ActorName string   `json:"actorName"`
	Others    int      `json:"others"` // how many other people changed the list
	Count     int      `json:"count"`  // how many tasks changed
	TaskIDs   []string `json:"taskIds"`
	Title     string   `json:"title,omitempty"`
	Titles    []string `json:"titles,omitempty"`
}

// pendingList is one list's changes for one person, gathered so far.
type pendingList struct {
	userID, projectID, projectName string
	actors                         []string // ids, newest first
	actorName                      string   // the newest actor's name
	tasks                          []string
	titles                         map[string]string
}

type listWindows struct {
	mu      gosync.Mutex
	pending map[string]*pendingList
}

// ListChanged implements notify.ListSink: it adds the change to the list's
// window, opening one (and its timer) when there is none.
func (s *Service) ListChanged(ctx context.Context, e notify.ListChanged) {
	if e.RecipientID == "" || e.ProjectID == "" {
		return
	}
	key := e.RecipientID + "\x00" + e.ProjectID
	w := &s.lists
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.pending == nil {
		w.pending = map[string]*pendingList{}
	}
	p, ok := w.pending[key]
	if !ok {
		if len(w.pending) >= maxPendingLists {
			s.log.Warn("push: list change dropped, too many pending lists")
			return
		}
		p = &pendingList{userID: e.RecipientID, projectID: e.ProjectID, titles: map[string]string{}}
		w.pending[key] = p
		ctx = context.WithoutCancel(ctx)
		s.inflight.Add(1)
		time.AfterFunc(s.listDelay, func() {
			defer s.inflight.Done()
			w.mu.Lock()
			done := w.pending[key]
			delete(w.pending, key)
			w.mu.Unlock()
			if done != nil {
				s.pushList(ctx, done)
			}
		})
	}
	p.add(e)
}

// add merges e into p: its actor first, its new tasks last.
func (p *pendingList) add(e notify.ListChanged) {
	if e.ProjectName != "" {
		p.projectName = e.ProjectName
	}
	actors := []string{e.ActorID}
	for _, a := range p.actors {
		if a != e.ActorID {
			actors = append(actors, a)
		}
	}
	p.actors, p.actorName = actors, e.ActorName
	for i, id := range e.TaskIDs {
		if _, seen := p.titles[id]; seen {
			continue
		}
		title := ""
		if i < len(e.TaskTitles) {
			title = e.TaskTitles[i]
		}
		p.titles[id] = title
		p.tasks = append(p.tasks, id)
	}
}

// pushList sends the gathered changes of one list to the person's enabled
// devices, unless they are away (the rules of sendTask).
func (s *Service) pushList(ctx context.Context, p *pendingList) {
	ctx, cancel := context.WithTimeout(ctx, notifyTimeout)
	defer cancel()
	ids := p.tasks[:min(len(p.tasks), maxListPushTasks)]
	payload := ListPayload{Type: "changes", ProjectID: p.projectID, ActorName: actorName(p.actorName),
		Others: len(p.actors) - 1, Count: len(p.tasks), TaskIDs: ids}
	titles := make([]string, 0, len(ids))
	for _, id := range ids {
		titles = append(titles, p.titles[id])
	}
	s.sendToDevices(ctx, p.userID, func(Notify) bool { return true }, func(withContent bool) any {
		q := payload
		if withContent {
			q.Title = readable(p.projectName)
			for _, t := range titles {
				if t = readable(t); t != "" {
					q.Titles = append(q.Titles, t)
				}
			}
			if len(q.Titles) != len(ids) {
				q.Titles = nil // all or none, so the device can pair them with the ids
			}
		}
		return q
	}, topicFor(p.projectID))
	// The iPhones too (iphone-notices): kept with the texts, which the notices
	// route leaves out where titles are not allowed.
	q := payload
	q.Title = readable(p.projectName)
	for _, t := range titles {
		if t = readable(t); t != "" {
			q.Titles = append(q.Titles, t)
		}
	}
	if len(q.Titles) != len(ids) {
		q.Titles = nil
	}
	s.keepNoticePayload(ctx, p.userID, func(Notify) bool { return true }, q)
}
