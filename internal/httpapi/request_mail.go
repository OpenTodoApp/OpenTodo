package httpapi

import (
	"context"
	"errors"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/mail"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The request emails the team's work causes (OpenSpec change desk-forms,
// design D8): request_reply when a member writes a public reply on a request,
// request_resolved when a request becomes resolved. Each goes only to the
// request's requester, carries only what the request page shows (its title,
// the public reply's text) and the page's link, and is limited per requester
// by outgoing email's own limits. Nothing is sent without a live request
// page, with the switch off, outside a desk, or for content the server can't
// read. A guest's own reply on the page sends nothing.

// requestMailTimeout bounds the sending of one batch's messages.
const requestMailTimeout = 2 * time.Minute

// requestMailJob is one message to send about a change.
type requestMailJob struct {
	kind              mail.Kind
	user, task, reply string
}

// requestMailJobs picks the changes that mail a requester: a public comment
// written by a member (not through a page), and a request status that became
// resolved.
func requestMailJobs(changes []opsync.Change) []requestMailJob {
	var jobs []requestMailJob
	for _, c := range changes {
		switch c.Entity {
		case "comment":
			v, ok := c.Fields["visibility"]
			if !ok || idOf(v.To) != opsync.CommentPublic || opsync.IsPageDevice(c.Origin) {
				continue
			}
			if p, ok := c.Fields["page_id"]; ok && !isNullish(p.To) {
				continue
			}
			if t, ok := c.Fields["task_id"]; ok {
				jobs = append(jobs, requestMailJob{kind: mail.KindRequestReply, user: c.UserID, task: idOf(t.To), reply: c.EntityID})
			}
		case "task":
			st, ok := c.Fields["request_status"]
			if ok && idOf(st.To) == opsync.RequestResolved && idOf(st.From) != opsync.RequestResolved {
				jobs = append(jobs, requestMailJob{kind: mail.KindRequestResolved, user: c.UserID, task: c.EntityID})
			}
		}
	}
	return jobs
}

// observeRequests is the sync observer of the request emails: it picks the
// changes at once and sends their messages in the background, since the
// observer runs on the writer's goroutine.
func (s *Server) observeRequests(ctx context.Context, changes []opsync.Change) {
	jobs := requestMailJobs(changes)
	if len(jobs) == 0 || s.mail == nil {
		return
	}
	s.requestMails.Go(func() {
		ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), requestMailTimeout)
		defer cancel()
		for _, j := range jobs {
			if err := s.mailRequestChange(ctx, j); err != nil {
				s.log.Warn("request message not sent", "kind", j.kind, "err", err)
			}
		}
	})
}

// mailRequestChange sends one request message after re-reading the request
// as the change's author sees it.
func (s *Server) mailRequestChange(ctx context.Context, j requestMailJob) error {
	if !s.requestMailOn(ctx) || !s.desksOn.On(ctx) {
		return nil
	}
	if enc, err := s.encryptionEnabled(ctx, j.user); err != nil || enc {
		return err
	}
	task, err := s.sync.Get(ctx, j.user, "task", j.task)
	if err != nil || task == nil || task.Deleted() {
		return err
	}
	q, ok := opsync.DecodeRequester(task["requester"])
	title := idOf(task["title"])
	if !ok || e2ee.IsCiphertext(title) {
		return nil
	}
	project, err := s.sync.Get(ctx, j.user, "project", idOf(task["project_id"]))
	if err != nil || project == nil || string(project["desk"]) != "true" {
		return err
	}
	vars := &mail.RequestVars{Title: title}
	if j.kind == mail.KindRequestReply {
		c, err := s.sync.Get(ctx, j.user, "comment", j.reply)
		if err != nil || c == nil || c.Deleted() || idOf(c["visibility"]) != opsync.CommentPublic || idOf(c["task_id"]) != j.task {
			return err
		}
		if vars.Text = idOf(c["body"]); vars.Text == "" || e2ee.IsCiphertext(vars.Text) {
			return nil
		}
	}
	secret, lang, err := s.auth.RequestPageMail(ctx, j.task)
	if errors.Is(err, auth.ErrNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	origin := s.cfg.Origin()
	err = s.mail.Send(ctx, mail.Message{Kind: j.kind, To: q.Email, Lang: lang, Origin: origin, ActorID: j.user,
		Vars: mail.Vars{Link: origin + "/t/" + secret + "/" + requestPageLabel, Request: vars}})
	if errors.Is(err, mail.ErrRateLimited) || errors.Is(err, mail.ErrDisabled) {
		return nil // audited by outgoing email
	}
	return err
}
