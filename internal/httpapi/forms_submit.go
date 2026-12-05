package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/mail"
	"github.com/OpenTodoApp/opentodo/internal/origin"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Submitting a request form and confirming a submission (OpenSpec change
// desk-forms, design D5, D8). A submission is validated, its files stored, and
// then either written at once as the request or, on a form with email
// confirmation, kept in form_pending until the link mailed to its requester is
// opened (POST /api/v1/forms/confirm). Both end in createRequest.

// submission is a validated request before it is written: what form_pending
// keeps while it waits for its confirmation.
type submission struct {
	Requester opsync.Requester           `json:"requester"`
	Body      map[string]json.RawMessage `json:"body"`
	Lang      string                     `json:"lang"`
	Files     []*formFile                `json:"files,omitempty"`
}

func (sub submission) bytes() int64 {
	var n int64
	for _, f := range sub.Files {
		n += f.Size
	}
	return n
}

// requestMailOn reports whether request emails can be sent: outgoing email
// works and emailed links can name the server (OPENTODO_BASE_URL).
func (s *Server) requestMailOn(ctx context.Context) bool {
	return s.mailEnabled(ctx) && s.cfg.Origin() != ""
}

// submitted answers a request created: the confirmation, the redirect, and
// the request page's link unless it was mailed to the requester (link ""),
// which only a confirmed submission's is (desk-forms D8).
func (s *Server) submitted(w http.ResponseWriter, lf liveForm, link string) {
	writeJSON(w, http.StatusCreated, map[string]any{"confirmation": idOf(lf.form["confirmation"]), "redirectUrl": redirectURL(lf.form),
		"pageLink": link, "emailed": link == "", "confirmEmail": false})
}

// awaitingConfirmation answers a submission kept for its confirmation: the
// same members, with the link mailed and nothing created yet.
func awaitingConfirmation(w http.ResponseWriter) {
	writeJSON(w, http.StatusAccepted, map[string]any{"confirmation": "", "redirectUrl": "", "pageLink": "", "emailed": true, "confirmEmail": true})
}

// handleFormSubmit turns a visitor's submission into a request, or into a
// confirmation mailed to its requester (desk-forms D5).
func (s *Server) handleFormSubmit(w http.ResponseWriter, r *http.Request) {
	lf, ok := s.resolveForm(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	// Before the body is read: files make it large.
	if !s.forms.submit.allow(clientIP(r) + "|" + lf.link.ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this form received too many requests, try again later")
		return
	}
	values, files, ok := s.readSubmission(w, r, lf)
	defer removeTmp(files)
	if !ok {
		return
	}
	// A slot of the daily cap is reserved before anything else is checked, so
	// concurrent submissions can't overrun it, and given back unless a request
	// is created (desk-forms D5).
	release, ok := s.forms.daily.reserve(lf.link.FormID)
	if !ok {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this form received too many requests, try again later")
		return
	}
	created := false
	defer func() {
		if !created {
			release()
		}
	}()
	age, fresh := s.stampAge(lf.link.ID, values.Get(formStamp))
	if !fresh {
		writeError(w, http.StatusBadRequest, "form_expired", "the form is out of date: reload it and send it again")
		return
	}
	confirm := string(lf.form["confirm_email"]) == "true"
	// A bot fills the hidden field or sends at once: it sees a success and
	// nothing is created (D5).
	if values.Get(formHoneypot) != "" || age < formMinFill {
		if confirm {
			awaitingConfirmation(w)
		} else {
			s.submitted(w, lf, s.publicOrigin(r)+"/t/"+ids.Secret(auth.TaskPageSecretBytes)+"/"+requestPageLabel)
		}
		return
	}
	if confirm && !s.requestMailOn(ctx) {
		writeError(w, http.StatusConflict, "confirmation_unavailable", "this form needs email confirmation, which this server can't send")
		return
	}
	sub := submission{Requester: opsync.Requester{Name: strings.TrimSpace(values.Get("name")), Email: strings.TrimSpace(values.Get("email"))},
		Lang: mail.LangFrom(r.Header.Get("Accept-Language"))}
	switch {
	case !utf8.ValidString(sub.Requester.Name) || !validName(sub.Requester.Name):
		writeError(w, http.StatusBadRequest, "invalid_input", "name: 1 to 40 characters on one line")
		return
	case !opsync.ValidEmail(sub.Requester.Email):
		writeError(w, http.StatusBadRequest, "invalid_input", "email: one email address")
		return
	}
	var msg string
	if sub.Body, msg = lf.taskBody(values); msg != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", msg)
		return
	}
	// A confirmation is mail a stranger causes: bounded per client address
	// across all forms and per form (desk-forms D8).
	if confirm && (!s.forms.confirmIP.allow(clientIP(r)) || !s.forms.mail.allow(lf.link.FormID)) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this form received too many requests, try again later")
		return
	}
	// An unconfirmed submission's files wait within the form's pending budget,
	// apart from the link creator's quota, which they join once confirmed.
	held, ok := s.storeFormFiles(ctx, w, lf, files, confirm)
	defer held()
	if !ok {
		return
	}
	sub.Files = files
	if confirm {
		if !s.awaitConfirmation(w, r, lf, sub) {
			s.removeFormFiles(files)
		}
		return
	}
	// Without a confirmation the address is unproven: nothing is mailed to it.
	if created = s.createRequest(w, r, lf, sub, false); !created {
		s.removeFormFiles(files)
	}
}

func validName(name string) bool {
	n := utf8.RuneCountInString(name)
	return n >= 1 && n <= opsync.MaxRequesterLen && !strings.ContainsAny(name, "\r\n")
}

// awaitConfirmation keeps a submission in form_pending and mails its
// requester the link that creates the request: /f/confirm#<secret>, whose page
// posts the secret to POST /api/v1/forms/confirm when its button is pressed.
// The secret stays in the fragment, so it reaches no server log, and the link
// carries nothing the visitor sent, not even the form's token. It reports
// whether the submission was kept.
func (s *Server) awaitConfirmation(w http.ResponseWriter, r *http.Request, lf liveForm, sub submission) bool {
	ctx := r.Context()
	s.sweepPendingForms(ctx)
	payload, err := json.Marshal(sub)
	if err != nil {
		s.internal(w, err)
		return false
	}
	pendingID, secret, err := s.auth.CreatePendingForm(ctx, auth.PendingForm{LinkID: lf.link.ID, FormID: lf.link.FormID, CreatedBy: lf.link.CreatedBy,
		Payload: payload, Bytes: sub.bytes()})
	if err != nil {
		s.internal(w, err)
		return false
	}
	origin := s.cfg.Origin()
	err = s.mail.Send(ctx, mail.Message{Kind: mail.KindRequestConfirm, To: sub.Requester.Email, Lang: sub.Lang, Origin: origin,
		ActorID: lf.link.CreatedBy, Owner: s.deskOwner(ctx, lf.link.CreatedBy, lf.project),
		Vars: mail.Vars{Link: origin + "/f/confirm#" + secret, Expiry: auth.FormPendingTTL}})
	if err != nil {
		if derr := s.auth.DeletePendingForm(context.WithoutCancel(ctx), pendingID); derr != nil {
			s.log.Warn("request form confirmation delete", "err", derr)
		}
		if errors.Is(err, mail.ErrRateLimited) {
			writeError(w, http.StatusTooManyRequests, "rate_limited", "too many messages to this address, try again later")
			return false
		}
		s.mailSendError(w, err)
		return false
	}
	awaitingConfirmation(w)
	return true
}

// deskOwner is the owner of the desk projectID, as actor sees it: the account
// whose request emails share one hourly cap (desk-forms D8).
func (s *Server) deskOwner(ctx context.Context, actor, projectID string) string {
	m, err := s.sync.ProjectMembers(ctx, actor, projectID)
	if err != nil || m.OwnerID == "" {
		return actor
	}
	return m.OwnerID
}

// handleFormConfirm creates the request a confirmation names, once: the body
// is {"secret": "otq_…"}, and the secret finds its form link (by id, still
// active and usable). An unknown, expired or used confirmation answers 404
// confirmation_invalid, an unusable link 404 form_invalid. The request's
// requester proved their address, so it is the only one its emails go to
// (desk-forms D8).
func (s *Server) handleFormConfirm(w http.ResponseWriter, r *http.Request) {
	publicHeaders(w)
	ctx := r.Context()
	ip := clientIP(r)
	if !s.forms.addr.allow(ip) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many requests, try again in a minute")
		return
	}
	var in struct {
		Secret string `json:"secret"`
	}
	if err := readJSON(r, &in); err != nil || in.Secret == "" {
		badBodyWith(w, err, "invalid_input", `body must be {"secret": "…"}`)
		return
	}
	// Guessing confirmations costs as much as guessing passwords: once an
	// address used up its attempts, not even a right guess is tried.
	if s.limiter.blocked(ip) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, try again later")
		return
	}
	s.sweepPendingForms(ctx)
	unknown := func() {
		if !s.limiter.allow(ip) {
			writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, try again later")
			return
		}
		writeError(w, http.StatusNotFound, "confirmation_invalid", auth.ErrFormPendingInvalid.Error())
	}
	linkID, err := s.auth.PendingFormLink(ctx, in.Secret)
	if errors.Is(err, auth.ErrFormPendingInvalid) {
		unknown()
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	l, err := s.auth.FormLinkByID(ctx, linkID)
	if errors.Is(err, auth.ErrFormLinkInvalid) {
		formInvalid(w)
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	lf, ok := s.openForm(w, r, l)
	if !ok {
		return
	}
	p, err := s.auth.ClaimPendingForm(ctx, lf.link.ID, in.Secret)
	if errors.Is(err, auth.ErrFormPendingInvalid) {
		unknown()
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	done := false
	var sub submission
	defer func() {
		// A confirmation that made no request can be opened again until it
		// expires; one swept meanwhile leaves its files to remove.
		if !done {
			kept, err := s.auth.ReleasePendingForm(context.WithoutCancel(ctx), p.ID)
			if err != nil {
				s.log.Warn("request form confirmation release", "err", err)
			}
			if !kept {
				s.removeFormFiles(sub.Files)
			}
		}
	}()
	if err := json.Unmarshal(p.Payload, &sub); err != nil {
		s.internal(w, err)
		return
	}
	// Confirmed, the files join the link creator's attachment quota.
	held, ok := s.holdFormQuota(ctx, w, lf, sub.bytes())
	defer held()
	if !ok {
		return
	}
	release, ok := s.forms.daily.reserve(lf.link.FormID)
	if !ok {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this form received too many requests, try again later")
		return
	}
	if done = s.createRequest(w, r, lf, sub, true); !done {
		release()
		return
	}
	if err := s.auth.DeletePendingForm(context.WithoutCancel(ctx), p.ID); err != nil {
		s.log.Warn("request form confirmation delete", "err", err)
	}
}

// sweepPendingForms removes some expired submissions and the files of those
// nobody was confirming.
func (s *Server) sweepPendingForms(ctx context.Context) {
	payloads, err := s.auth.TakeExpiredPendingForms(context.WithoutCancel(ctx), 20)
	if err != nil {
		s.log.Warn("request form confirmations sweep", "err", err)
		return
	}
	s.removeFormFiles(pendingFiles(payloads))
}

// pendingFormFiles are the files of uid's unconfirmed submissions, whose rows
// go with the account: the caller removes them once it is deleted.
func (s *Server) pendingFormFiles(ctx context.Context, uid string) []*formFile {
	payloads, err := s.auth.UnclaimedPendingForms(ctx, uid)
	if err != nil {
		s.log.Warn("request form confirmations of a deleted account", "err", err)
	}
	return pendingFiles(payloads)
}

// pendingFiles are the files that submissions' payloads hold.
func pendingFiles(payloads [][]byte) []*formFile {
	var files []*formFile
	for _, raw := range payloads {
		var sub submission
		if json.Unmarshal(raw, &sub) == nil {
			files = append(files, sub.Files...)
		}
	}
	return files
}

// createRequest writes the request as ops by the link's creator from the
// device form:<form-id>, with the form's presets and the submission's files,
// publishes its page and, when the requester proved their address by
// confirming the submission, mails them its link; otherwise the link is only
// shown on screen, once, and no request email ever goes to that address
// (desk-forms D8). It reports whether the request was written; the caller
// removes the files when it was not.
func (s *Server) createRequest(w http.ResponseWriter, r *http.Request, lf liveForm, sub submission, proven bool) bool {
	ctx := r.Context()
	creator := lf.link.CreatedBy
	now := s.now().UnixMilli()
	body := sub.Body
	if body == nil {
		body = map[string]json.RawMessage{}
	}
	p := opsync.DecodeFormPresets(lf.form["presets"])
	if _, has := body["priority"]; !has {
		body["priority"] = mustJSON(4)
		if p.Priority > 0 {
			body["priority"] = mustJSON(p.Priority)
		}
	}
	if len(p.Labels) > 0 {
		body["labels"] = mustJSON(p.Labels)
	}
	if p.SectionID != "" {
		body["section_id"] = mustJSON(p.SectionID)
	}
	if p.AssigneeID != "" {
		body["assignee_id"] = mustJSON(p.AssigneeID)
	}
	if p.Billable {
		body["billable"] = json.RawMessage("true")
	}
	formID := idOf(lf.form["id"])
	body["project_id"] = mustJSON(lf.project)
	body["origin"] = mustJSON(origin.Origin{Kind: origin.KindForm, ID: formID, Title: truncateRunes(lf.name, origin.MaxTitle)})
	body["requester"] = mustJSON(sub.Requester)
	body["request_status"] = mustJSON(opsync.RequestNew)
	body["created_at"] = mustJSON(now)
	body["position"] = mustJSON(now)
	// The presets are the desk's own: a stale one (a deleted section, a label or
	// assignee that no longer applies) makes the form unavailable rather than
	// telling a visitor about the desk's internals.
	unavailable := func(why string, err error) {
		s.log.Warn("request form refused a submission", "form", formID, "why", why, "err", err)
		writeError(w, http.StatusConflict, "form_unavailable", "this form can't take requests right now")
	}
	if msg, err := s.checkTaskFields(ctx, creator, body, nil); err != nil || msg != "" {
		unavailable(msg, err)
		return false
	}
	if msg, err := s.checkReferences(ctx, creator, "task", body); err != nil || msg != "" {
		unavailable(msg, err)
		return false
	}
	if msg, err := s.checkSections(ctx, creator, "task", body, nil); err != nil || msg != "" {
		unavailable(msg, err)
		return false
	}
	id := ids.New()
	device := opsync.FormDevice(formID)
	ts := s.opTS()
	ops := append(deviceOps("task", id, body, ts, device), s.attachmentOps(id, creator, sub.Files, ts, device)...)
	if _, err := s.applyAs(ctx, creator, device, ops); err != nil {
		if !writeLimited(w, err) {
			unavailable("apply", err)
		}
		return false
	}
	u, err := s.auth.UserByID(ctx, creator)
	if err != nil {
		s.internal(w, err)
		return true
	}
	in := auth.PublishInput{TaskID: id, Rights: "reply", Label: requestPageLabel, Request: true}
	if proven {
		in.MailTo, in.Lang = sub.Requester.Email, sub.Lang
	}
	_, secret, err := s.auth.PublishTaskPage(ctx, u, in)
	if err != nil {
		s.internal(w, err)
		return true
	}
	link := s.publicOrigin(r) + "/t/" + secret + "/" + requestPageLabel
	if proven && s.mailRequestReceived(ctx, lf, sub, idOf(body["title"]), secret) {
		link = ""
	}
	s.submitted(w, lf, link)
	return true
}

// mailRequestReceived sends the requester, whose address is proven, the
// request_received message with the page's link, within the form's mail
// limit, and reports whether it was sent; when not, the page link is shown on
// the confirmation screen instead.
func (s *Server) mailRequestReceived(ctx context.Context, lf liveForm, sub submission, title, secret string) bool {
	if !s.requestMailOn(ctx) || !s.forms.mail.allow(lf.link.FormID) {
		return false
	}
	origin := s.cfg.Origin()
	err := s.mail.Send(ctx, mail.Message{Kind: mail.KindRequestReceived, To: sub.Requester.Email, Lang: sub.Lang, Origin: origin,
		ActorID: lf.link.CreatedBy, Owner: s.deskOwner(ctx, lf.link.CreatedBy, lf.project),
		Vars: mail.Vars{Link: origin + "/t/" + secret + "/" + requestPageLabel, Request: &mail.RequestVars{Title: title}}})
	if err != nil {
		s.log.Warn("request received message not sent", "form", lf.link.FormID, "err", err)
		return false
	}
	return true
}
