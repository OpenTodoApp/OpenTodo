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
// opened (POST /api/v1/forms/{token}/confirm). Both end in createRequest.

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
// the request page's link unless it was mailed to the requester (link "").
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
		switch {
		case confirm:
			awaitingConfirmation(w)
		case s.requestMailOn(ctx):
			s.submitted(w, lf, "")
		default:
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
	if confirm && !s.forms.mail.allow(lf.link.FormID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this form received too many requests, try again later")
		return
	}
	held, ok := s.storeFormFiles(ctx, w, lf, files)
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
	if created = s.createRequest(w, r, lf, sub); !created {
		s.removeFormFiles(files)
	}
}

func validName(name string) bool {
	n := utf8.RuneCountInString(name)
	return n >= 1 && n <= opsync.MaxRequesterLen && !strings.ContainsAny(name, "\r\n")
}

// awaitConfirmation keeps a submission in form_pending and mails its
// requester the link that creates the request: /f/<token>#confirm=<secret>,
// whose page posts the secret to the confirm route. The secret stays in the
// fragment, so it reaches no server log. It reports whether the submission
// was kept.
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
	token, _, _ := strings.Cut(r.PathValue("token"), "/")
	origin := s.cfg.Origin()
	err = s.mail.Send(ctx, mail.Message{Kind: mail.KindRequestConfirm, To: sub.Requester.Email, Lang: sub.Lang, Origin: origin,
		ActorID: lf.link.CreatedBy, Vars: mail.Vars{Link: origin + "/f/" + token + "#confirm=" + secret, Expiry: auth.FormPendingTTL}})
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

// handleFormConfirm creates the request a confirmation link names, once: the
// body is {"secret": "otq_…"}. An unknown, expired or used confirmation
// answers 404 confirmation_invalid.
func (s *Server) handleFormConfirm(w http.ResponseWriter, r *http.Request) {
	lf, ok := s.resolveForm(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	s.sweepPendingForms(ctx)
	var in struct {
		Secret string `json:"secret"`
	}
	if err := readJSON(r, &in); err != nil || in.Secret == "" {
		badBodyWith(w, err, "invalid_input", `body must be {"secret": "…"}`)
		return
	}
	p, err := s.auth.ClaimPendingForm(ctx, lf.link.ID, in.Secret)
	if errors.Is(err, auth.ErrFormPendingInvalid) {
		// Guessing confirmations costs as much as guessing passwords.
		if !s.limiter.allow(clientIP(r)) {
			writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, try again later")
			return
		}
		writeError(w, http.StatusNotFound, "confirmation_invalid", auth.ErrFormPendingInvalid.Error())
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	done := false
	defer func() {
		// A confirmation that made no request can be opened again until it expires.
		if !done {
			if err := s.auth.ReleasePendingForm(context.WithoutCancel(ctx), p.ID); err != nil {
				s.log.Warn("request form confirmation release", "err", err)
			}
		}
	}()
	var sub submission
	if err := json.Unmarshal(p.Payload, &sub); err != nil {
		s.internal(w, err)
		return
	}
	release, ok := s.forms.daily.reserve(lf.link.FormID)
	if !ok {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this form received too many requests, try again later")
		return
	}
	if done = s.createRequest(w, r, lf, sub); !done {
		release()
		return
	}
	if err := s.auth.DeletePendingForm(context.WithoutCancel(ctx), p.ID); err != nil {
		s.log.Warn("request form confirmation delete", "err", err)
	}
}

// sweepPendingForms removes some expired submissions and their files.
func (s *Server) sweepPendingForms(ctx context.Context) {
	payloads, err := s.auth.TakeExpiredPendingForms(context.WithoutCancel(ctx), 20)
	if err != nil {
		s.log.Warn("request form confirmations sweep", "err", err)
		return
	}
	for _, raw := range payloads {
		var sub submission
		if json.Unmarshal(raw, &sub) == nil {
			s.removeFormFiles(sub.Files)
		}
	}
}

// createRequest writes the request as ops by the link's creator from the
// device form:<form-id>, with the form's presets and the submission's files,
// publishes its page and mails the requester its link. It reports whether the
// request was written; the caller removes the files when it was not.
func (s *Server) createRequest(w http.ResponseWriter, r *http.Request, lf liveForm, sub submission) bool {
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
	_, secret, err := s.auth.PublishTaskPage(ctx, u, auth.PublishInput{TaskID: id, Rights: "reply", Label: requestPageLabel, Request: true, Lang: sub.Lang})
	if err != nil {
		s.internal(w, err)
		return true
	}
	link := s.publicOrigin(r) + "/t/" + secret + "/" + requestPageLabel
	if s.mailRequestReceived(ctx, lf, sub, idOf(body["title"]), secret) {
		link = ""
	}
	s.submitted(w, lf, link)
	return true
}

// mailRequestReceived sends the requester the request_received message with
// the page's link, within the form's mail limit, and reports whether it was
// sent; when not, the page link is shown on the confirmation screen instead.
func (s *Server) mailRequestReceived(ctx context.Context, lf liveForm, sub submission, title, secret string) bool {
	if !s.requestMailOn(ctx) || !s.forms.mail.allow(lf.link.FormID) {
		return false
	}
	origin := s.cfg.Origin()
	err := s.mail.Send(ctx, mail.Message{Kind: mail.KindRequestReceived, To: sub.Requester.Email, Lang: sub.Lang, Origin: origin,
		ActorID: lf.link.CreatedBy, Vars: mail.Vars{Link: origin + "/t/" + secret + "/" + requestPageLabel, Request: &mail.RequestVars{Title: title}}})
	if err != nil {
		s.log.Warn("request received message not sent", "form", lf.link.FormID, "err", err)
		return false
	}
	return true
}
