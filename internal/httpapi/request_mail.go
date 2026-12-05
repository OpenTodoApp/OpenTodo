package httpapi

import (
	"context"
	"errors"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/e2ee"
	"github.com/OpenTodoApp/opentodo/internal/importer"
	"github.com/OpenTodoApp/opentodo/internal/mail"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The request emails the team's work causes (OpenSpec change desk-forms,
// design D8): request_reply when a member writes a public reply on a request,
// request_resolved when a request becomes resolved. Each goes only to the
// address its requester proved by confirming their submission, and only
// while the request's requester still has that address: nothing goes to an
// address a stranger typed or a member wrote. Each carries only what the
// request page shows (its title, the public reply's text) and a link to the
// page minted for that message, and is limited by outgoing email's request
// limits. Nothing is sent without a live request page, with the switch off,
// outside a desk, or for content the server can't read. A guest's own reply on
// the page sends nothing. Pointing a request at another address revokes its
// page, so the new address gets neither mail nor the old link.

// requestMailTimeout bounds the sending of one batch's messages.
const requestMailTimeout = 2 * time.Minute

// requestRevoke is the job of a request whose requester's address changed.
const requestRevoke mail.Kind = "revoke"

// requestMailJob is one message to send, or page to revoke, about a change.
type requestMailJob struct {
	kind              mail.Kind
	user, task, reply string
}

// requestMailJobs picks the changes that mail a requester: a comment written
// by a member (not through a page) that became public, and a request status
// that became resolved; and those that revoke a request's page: its requester
// pointed at another address by anyone but the form that created it.
func requestMailJobs(changes []opsync.Change) []requestMailJob {
	var jobs []requestMailJob
	for _, c := range changes {
		// An import (the restore of an own export and its undo included)
		// replays history: its public comments and resolutions were mailed,
		// if at all, when they happened. A requester it repoints still
		// revokes the page.
		replay := c.Origin == importer.Device
		switch c.Entity {
		case "comment":
			v, ok := c.Fields["visibility"]
			if replay || !ok || idOf(v.To) != opsync.CommentPublic || idOf(v.From) == opsync.CommentPublic || opsync.IsPageDevice(c.Origin) {
				continue
			}
			if p, ok := c.Fields["page_id"]; ok && !isNullish(p.To) {
				continue
			}
			if t, ok := c.Fields["task_id"]; ok {
				jobs = append(jobs, requestMailJob{kind: mail.KindRequestReply, user: c.UserID, task: idOf(t.To), reply: c.EntityID})
			}
		case "task":
			if q, ok := c.Fields["requester"]; ok && repointed(q, c.Origin) {
				jobs = append(jobs, requestMailJob{kind: requestRevoke, user: c.UserID, task: c.EntityID})
			}
			st, ok := c.Fields["request_status"]
			if ok && !replay && idOf(st.To) == opsync.RequestResolved && idOf(st.From) != opsync.RequestResolved {
				jobs = append(jobs, requestMailJob{kind: mail.KindRequestResolved, user: c.UserID, task: c.EntityID})
			}
		}
	}
	return jobs
}

// repointed reports whether a requester change gives the request another
// address: not the form's own write, and not a cleared requester (whose page
// stays a request page, D6, and mails nobody).
func repointed(q opsync.FieldChange, origin string) bool {
	if strings.HasPrefix(origin, opsync.FormDevicePrefix) {
		return false
	}
	to, ok := opsync.DecodeRequester(q.To)
	if !ok {
		return false
	}
	from, _ := opsync.DecodeRequester(q.From)
	return from.Email != to.Email
}

// observeRequests is the sync observer of the request emails: it picks the
// changes at once and sends their messages in the background, since the
// observer runs on the writer's goroutine.
func (s *Server) observeRequests(ctx context.Context, changes []opsync.Change) {
	jobs := requestMailJobs(changes)
	if len(jobs) == 0 {
		return
	}
	s.requestMails.Go(func() {
		ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), requestMailTimeout)
		defer cancel()
		for _, j := range jobs {
			if err := s.requestChange(ctx, j); err != nil {
				s.log.Warn("request message not sent", "kind", j.kind, "err", err)
			}
		}
	})
}

// requestChange revokes a repointed request's page, or sends one message.
func (s *Server) requestChange(ctx context.Context, j requestMailJob) error {
	if j.kind != requestRevoke {
		return s.mailRequestChange(ctx, j)
	}
	if err := s.auth.RevokeRequestPage(ctx, j.user, j.task); err != nil && !errors.Is(err, auth.ErrNotFound) {
		return err
	}
	return nil
}

// mailRequestChange sends one request message after re-reading the request
// as the change's author sees it.
func (s *Server) mailRequestChange(ctx context.Context, j requestMailJob) error {
	if s.mail == nil || !s.requestMailOn(ctx) || !s.desksOn.On(ctx) {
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
	projectID := idOf(task["project_id"])
	project, err := s.sync.Get(ctx, j.user, "project", projectID)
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
	target, err := s.auth.RequestPageMail(ctx, j.task)
	if errors.Is(err, auth.ErrNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	// Only the proven address, and only while the request is still its.
	if q.Email != target.Email {
		return nil
	}
	secret, err := s.auth.MintRequestPageLink(ctx, target.PageID)
	if err != nil {
		return err
	}
	origin := s.cfg.Origin()
	err = s.mail.Send(ctx, mail.Message{Kind: j.kind, To: target.Email, Lang: target.Lang, Origin: origin, ActorID: j.user,
		Owner: s.deskOwner(ctx, j.user, projectID), Vars: mail.Vars{Link: origin + "/t/" + secret + "/" + requestPageLabel, Request: vars}})
	if err != nil {
		if derr := s.auth.DropRequestPageLink(ctx, secret); derr != nil {
			s.log.Warn("request page link not dropped", "err", derr)
		}
	}
	if errors.Is(err, mail.ErrRateLimited) || errors.Is(err, mail.ErrDisabled) {
		return nil // audited by outgoing email
	}
	return err
}
