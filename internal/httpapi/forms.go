package httpapi

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/origin"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Service desks and request forms (OpenSpec change `desk-forms`). A project in
// desk mode takes requests through its forms: the owner and admins publish a
// form as a revocable link, and anyone with the link submits a request without
// an account. The public routes never authenticate (a session cookie is
// ignored), answer one uniform 404 for every unusable link, and a submission is
// written as ops by the link's creator from the device form:<form-id> (D5).

// Abuse limits of the public routes (desk-forms D5).
const (
	formSubmitsPerHour = 10  // per client address and form
	formDailyCap       = 200 // requests created per form; refused and bot submissions don't count
	formAddrPerMinute  = 120 // public form requests per client address
	// Per link, far above one address's limit, so a single address can't
	// make a form unavailable to everyone else.
	formLinkPerMinute = 20 * formAddrPerMinute
	formMinFill       = 3 * time.Second
	formMaxAge        = 24 * time.Hour
	formMaxBody       = 64 << 10
	formHoneypot      = opsync.FormHoneypotKey
	formStamp         = opsync.FormStampKey
	maxRequestTitle   = 500
	maxRequestText    = 10000
	requestReopenDays = 14
	requestPageLabel  = "request"
)

type formLimiters struct {
	create, read, submit, daily, addr *rateLimiter
	// key signs a form page's load time; a restart asks open pages to reload.
	key []byte
}

func (s *Server) registerFormRoutes(mux *routes) {
	s.forms = formLimiters{
		create: s.limit("form.create", 20, time.Hour),
		read:   s.limit("form.read", formLinkPerMinute, time.Minute),
		submit: s.limit("form.submit", formSubmitsPerHour, time.Hour),
		daily:  s.limit("form.daily", formDailyCap, 24*time.Hour),
		addr:   s.limit("form.addr", formAddrPerMinute, time.Minute),
		key:    make([]byte, 32),
	}
	if _, err := rand.Read(s.forms.key); err != nil {
		panic(err)
	}
	s.switchRoutes(mux, "/api/v1/settings/desks", switchRoute{sw: s.desksOn,
		get: signedIn, put: ownerOnly("manage service desks").DemoDenied()})
	manage := signedIn.FullTokens().DemoDenied()
	mux.handle("POST /api/v1/forms/{id}/link", manage.Recent(), s.handleCreateFormLink)
	mux.handle("GET /api/v1/forms/{id}/link", manage, s.handleFormLinkStatus)
	mux.handle("DELETE /api/v1/forms/{id}/link", manage, s.handleRevokeFormLink)
	const why = "request forms, OpenSpec desk-forms: anyone with the link opens the form and submits a request; the secret in the address is the credential"
	mux.handle("GET /api/v1/forms/{token}", public(why).DemoDenied(), s.handleFormDefinition)
	mux.handle("POST /api/v1/forms/{token}/submit", public(why).DemoDenied(), s.handleFormSubmit)
}

// deskUnavailable is why a desk can't be turned on for uid ("" when it can):
// the owner switch and end-to-end encryption (desk-forms D7).
func (s *Server) deskUnavailable(ctx context.Context, uid string) (string, error) {
	if !s.desksOn.On(ctx) {
		return "the server owner has not enabled service desks", nil
	}
	on, err := s.encryptionEnabled(ctx, uid)
	if err != nil || !on {
		return "", err
	}
	return "the server must read requests to serve forms, request pages and emails, so a desk can't live in an account with end-to-end encryption", nil
}

// deskOK answers 409 desk_unavailable for a project write that turns desk mode
// on when it can't be on, and reports whether the write may go on.
func (s *Server) deskOK(ctx context.Context, w http.ResponseWriter, uid, entity string, body map[string]json.RawMessage) bool {
	if entity != "project" || string(body["desk"]) != "true" {
		return true
	}
	why, err := s.deskUnavailable(ctx, uid)
	if err != nil {
		s.internal(w, err)
		return false
	}
	if why != "" {
		writeError(w, http.StatusConflict, "desk_unavailable", why)
		return false
	}
	return true
}

// requestStatusOK refuses a task's request_status outside the five statuses
// (empty clears it). Sync accepts any string, which clients read as open.
func requestStatusOK(body map[string]json.RawMessage) string {
	raw, has := body["request_status"]
	if !has {
		return ""
	}
	v := idOf(raw)
	if v == "" && string(raw) == `""` {
		return ""
	}
	for _, st := range opsync.RequestStatuses {
		if v == st {
			return ""
		}
	}
	return "request_status must be \"\" or one of new, open, waiting, resolved, closed"
}

// formManager loads the form a management route names and checks that the
// caller may publish it: the owner or an admin of its desk.
func (s *Server) formManager(w http.ResponseWriter, r *http.Request) (opsync.Entity, bool) {
	uid := userFrom(r.Context()).ID
	f, err := s.sync.Get(r.Context(), uid, "form", r.PathValue("id"))
	if err != nil {
		s.internal(w, err)
		return nil, false
	}
	if f == nil || f.Deleted() {
		writeError(w, http.StatusNotFound, "not_found", "form not found")
		return nil, false
	}
	live, _, role, err := s.sync.ProjectStatus(r.Context(), uid, idOf(f["project_id"]))
	if err != nil {
		s.internal(w, err)
		return nil, false
	}
	if !live {
		writeError(w, http.StatusNotFound, "not_found", "form not found")
		return nil, false
	}
	if role != opsync.RoleOwner && role != opsync.RoleAdmin {
		writeError(w, http.StatusForbidden, "forbidden", "only the desk's owner and admins can publish its forms")
		return nil, false
	}
	return f, true
}

func (s *Server) handleCreateFormLink(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	u := userFrom(ctx)
	f, ok := s.formManager(w, r)
	if !ok {
		return
	}
	pid := idOf(f["project_id"])
	project, err := s.sync.Get(ctx, u.ID, "project", pid)
	if err != nil {
		s.internal(w, err)
		return
	}
	if project == nil || string(project["desk"]) != "true" {
		writeError(w, http.StatusConflict, "desk_unavailable", "the form's project is not a desk")
		return
	}
	if why, err := s.deskUnavailable(ctx, u.ID); err != nil {
		s.internal(w, err)
		return
	} else if why != "" {
		writeError(w, http.StatusConflict, "desk_unavailable", why)
		return
	}
	if !s.forms.create.allow(u.ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many form links created, try again later")
		return
	}
	l, secret, err := s.auth.CreateFormLink(ctx, u, idOf(f["id"]), pid)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"id": l.ID, "formId": l.FormID, "createdAt": l.CreatedAt, "lastUsedAt": nil,
		"link": s.publicOrigin(r) + "/f/" + secret})
}

func (s *Server) handleFormLinkStatus(w http.ResponseWriter, r *http.Request) {
	f, ok := s.formManager(w, r)
	if !ok {
		return
	}
	l, err := s.auth.ActiveFormLink(r.Context(), idOf(f["id"]))
	if errors.Is(err, auth.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "this form has no active link")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, l)
}

func (s *Server) handleRevokeFormLink(w http.ResponseWriter, r *http.Request) {
	f, ok := s.formManager(w, r)
	if !ok {
		return
	}
	err := s.auth.RevokeFormLink(r.Context(), userFrom(r.Context()).ID, idOf(f["id"]))
	switch {
	case errors.Is(err, auth.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "this form has no active link")
	case err != nil:
		s.internal(w, err)
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}

// liveForm is a usable form behind a link, as its creator sees it.
type liveForm struct {
	link    *auth.ResolvedFormLink
	form    opsync.Entity
	fields  []opsync.FormField
	defs    map[string]opsync.Entity // the desk's custom fields by id
	name    string
	project string
}

// resolveForm runs the limits and use-time checks every public form route
// shares (desk-forms D4, D7): the client address limit, the secret (unknown
// ones charged to the sign-in limiter), the link's own limit, the owner switch,
// the creator's account and role, the desk, the form and its title field. On
// failure it has answered and returns ok=false.
func (s *Server) resolveForm(w http.ResponseWriter, r *http.Request) (liveForm, bool) {
	publicHeaders(w)
	ctx := r.Context()
	ip := clientIP(r)
	if !s.forms.addr.allow(ip) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many requests, try again in a minute")
		return liveForm{}, false
	}
	invalid := func() (liveForm, bool) {
		writeError(w, http.StatusNotFound, "form_invalid", auth.ErrFormLinkInvalid.Error())
		return liveForm{}, false
	}
	l, err := s.auth.LookupFormLink(ctx, r.PathValue("token"))
	if errors.Is(err, auth.ErrFormLinkInvalid) {
		// Guessing links costs as much as guessing passwords.
		if !s.limiter.allow(ip) {
			writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, try again later")
			return liveForm{}, false
		}
		return invalid()
	}
	if err != nil {
		s.internal(w, err)
		return liveForm{}, false
	}
	if !s.forms.read.allow(l.ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this form is used too often, try again later")
		return liveForm{}, false
	}
	lf, ok, err := s.usableForm(ctx, l)
	if err != nil {
		s.internal(w, err)
		return liveForm{}, false
	}
	if !ok {
		return invalid()
	}
	if err := s.auth.TouchFormLink(ctx, l.ID); err != nil {
		s.log.Warn("form link last use", "err", err)
	}
	return lf, true
}

// usableForm re-checks an active link against current state: the switch is on,
// the creator is active, without encryption and still the desk's owner or
// admin, the desk is live, not archived and still a desk, and the form is live
// with a readable field list that has a title field.
func (s *Server) usableForm(ctx context.Context, l *auth.ResolvedFormLink) (liveForm, bool, error) {
	if l.CreatorDeactivated || !s.desksOn.On(ctx) {
		return liveForm{}, false, nil
	}
	if enc, err := s.encryptionEnabled(ctx, l.CreatedBy); err != nil || enc {
		return liveForm{}, false, err
	}
	live, _, role, err := s.sync.ProjectStatus(ctx, l.CreatedBy, l.ProjectID)
	if err != nil || !live || (role != opsync.RoleOwner && role != opsync.RoleAdmin) {
		return liveForm{}, false, err
	}
	project, err := s.sync.Get(ctx, l.CreatedBy, "project", l.ProjectID)
	if err != nil || project == nil || string(project["desk"]) != "true" || string(project["archived"]) == "true" {
		return liveForm{}, false, err
	}
	f, err := s.sync.Get(ctx, l.CreatedBy, "form", l.FormID)
	if err != nil || f == nil || f.Deleted() || idOf(f["project_id"]) != l.ProjectID {
		return liveForm{}, false, err
	}
	fields, ok := opsync.DecodeFormFields(f["fields"])
	if !ok || !hasTitleField(fields) {
		return liveForm{}, false, nil
	}
	lf := liveForm{link: l, form: f, fields: fields, defs: map[string]opsync.Entity{}, name: idOf(f["name"]), project: l.ProjectID}
	loaded := false
	for _, fd := range fields {
		id, custom := strings.CutPrefix(fd.Target, opsync.FieldTargetPrefix)
		if !custom {
			continue
		}
		if !loaded {
			loaded = true
			tree, err := s.loadFieldTree(ctx, l.CreatedBy)
			if err != nil {
				return liveForm{}, false, err
			}
			for _, d := range tree.applicable(l.ProjectID) {
				lf.defs[idOf(d["id"])] = d
			}
		}
		if lf.defs[id] == nil {
			// A field whose definition is gone or elsewhere makes the form unusable
			// until the desk fixes it, rather than dropping what a visitor typed.
			return liveForm{}, false, nil
		}
	}
	return lf, true, nil
}

func hasTitleField(fields []opsync.FormField) bool {
	for _, f := range fields {
		if f.Target == "title" {
			return true
		}
	}
	return false
}

// publicKind is how the form page draws a field.
func (lf liveForm) publicKind(fd opsync.FormField) (string, []string) {
	switch fd.Target {
	case "title":
		return "text", nil
	case "description":
		return "textarea", nil
	case "priority":
		return "priority", nil
	case "due", "deadline":
		return "date", nil
	}
	d := lf.defs[strings.TrimPrefix(fd.Target, opsync.FieldTargetPrefix)]
	typ := rawStr(d, "type")
	if typ != "choice" {
		return typ, nil
	}
	var opts []string
	for _, o := range strings.Split(rawStr(d, "options"), "\n") {
		if o = strings.TrimSpace(o); o != "" {
			opts = append(opts, o)
		}
	}
	return typ, opts
}

// sign is the signed load time of a form page: "<unix ms>.<hmac>".
func (s *Server) formStamp(linkID string, at time.Time) string {
	ms := strconv.FormatInt(at.UnixMilli(), 10)
	m := hmac.New(sha256.New, s.forms.key)
	m.Write([]byte(linkID + ":" + ms))
	return ms + "." + hex.EncodeToString(m.Sum(nil))
}

// stampAge checks a stamp of linkID and returns how long ago it was made; ok is
// false for a missing, forged or expired one.
func (s *Server) stampAge(linkID, stamp string) (time.Duration, bool) {
	ms, _, found := strings.Cut(stamp, ".")
	at, err := strconv.ParseInt(ms, 10, 64)
	if !found || err != nil || !hmac.Equal([]byte(stamp), []byte(s.formStamp(linkID, time.UnixMilli(at)))) {
		return 0, false
	}
	age := s.now().Sub(time.UnixMilli(at))
	return age, age >= 0 && age <= formMaxAge
}

// handleFormDefinition serves what the form page shows: the form's name, its
// fields as a visitor sees them, the confirmation choices and a signed load
// time. Never the desk, its ids or the form's presets.
func (s *Server) handleFormDefinition(w http.ResponseWriter, r *http.Request) {
	lf, ok := s.resolveForm(w, r)
	if !ok {
		return
	}
	fields := []map[string]any{}
	for _, fd := range lf.fields {
		kind, opts := lf.publicKind(fd)
		item := map[string]any{"key": fd.Key, "label": fd.Label, "help": fd.Help, "required": fd.Required, "kind": kind}
		if opts != nil {
			item["options"] = opts
		}
		fields = append(fields, item)
	}
	writeJSON(w, http.StatusOK, map[string]any{"name": lf.name, "fields": fields,
		"attachments": false, "confirmEmail": string(lf.form["confirm_email"]) == "true",
		"honeypot": formHoneypot, "stamp": s.formStamp(lf.link.ID, s.now())})
}

// redirectURL is the form's redirect when it is an http(s) URL.
func redirectURL(f opsync.Entity) string {
	u := idOf(f["redirect_url"])
	if origin.ValidURL(u) {
		return u
	}
	return ""
}

// submitted answers a submission: the confirmation, the redirect and the
// request page's link.
func (s *Server) submitted(w http.ResponseWriter, r *http.Request, lf liveForm, link string) {
	writeJSON(w, http.StatusCreated, map[string]any{"confirmation": idOf(lf.form["confirmation"]), "redirectUrl": redirectURL(lf.form), "pageLink": link})
}

// handleFormSubmit turns a visitor's submission into a request (desk-forms D5).
func (s *Server) handleFormSubmit(w http.ResponseWriter, r *http.Request) {
	lf, ok := s.resolveForm(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, formMaxBody)
	if err := r.ParseMultipartForm(formMaxBody); err != nil && !errors.Is(err, http.ErrNotMultipart) {
		writeError(w, http.StatusBadRequest, "invalid_input", "the body must be a form of at most 64 KB")
		return
	}
	if r.MultipartForm != nil && len(r.MultipartForm.File) > 0 {
		writeError(w, http.StatusBadRequest, "invalid_input", "attachments: this form takes no files")
		return
	}
	if !s.forms.submit.allow(clientIP(r) + "|" + lf.link.ID) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this form received too many requests, try again later")
		return
	}
	// A slot of the daily cap is reserved before anything else, so concurrent
	// submissions can't overrun it, and given back unless a request is created
	// (desk-forms D5).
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
	age, fresh := s.stampAge(lf.link.ID, r.PostForm.Get(formStamp))
	if !fresh {
		writeError(w, http.StatusBadRequest, "form_expired", "the form is out of date: reload it and send it again")
		return
	}
	fake := func() {
		s.submitted(w, r, lf, s.publicOrigin(r)+"/t/"+ids.Secret(auth.TaskPageSecretBytes)+"/"+requestPageLabel)
	}
	// A bot fills the hidden field or sends at once: it sees a success and
	// nothing is created (D5).
	if r.PostForm.Get(formHoneypot) != "" || age < formMinFill {
		fake()
		return
	}
	if string(lf.form["confirm_email"]) == "true" {
		writeError(w, http.StatusConflict, "confirmation_unavailable", "this form needs email confirmation, which this server does not offer yet")
		return
	}
	req := opsync.Requester{Name: strings.TrimSpace(r.PostForm.Get("name")), Email: strings.TrimSpace(r.PostForm.Get("email"))}
	switch {
	case !utf8.ValidString(req.Name) || !validName(req.Name):
		writeError(w, http.StatusBadRequest, "invalid_input", "name: 1 to 40 characters on one line")
		return
	case !opsync.ValidEmail(req.Email):
		writeError(w, http.StatusBadRequest, "invalid_input", "email: one email address")
		return
	}
	body, msg := lf.taskBody(r.PostForm)
	if msg != "" {
		writeError(w, http.StatusBadRequest, "invalid_input", msg)
		return
	}
	created = s.createRequest(w, r, lf, req, body)
}

func validName(name string) bool {
	n := utf8.RuneCountInString(name)
	return n >= 1 && n <= opsync.MaxRequesterLen && !strings.ContainsAny(name, "\r\n")
}

// taskBody maps the visitor's values onto task fields, or names the first
// missing or invalid one.
func (lf liveForm) taskBody(values url.Values) (map[string]json.RawMessage, string) {
	body := map[string]json.RawMessage{}
	custom := map[string]json.RawMessage{}
	for _, fd := range lf.fields {
		v := strings.TrimSpace(values.Get(fd.Key))
		if !utf8.ValidString(v) {
			return nil, fd.Key + ": must be text"
		}
		if v == "" {
			if fd.Required {
				return nil, fd.Key + ": required"
			}
			continue
		}
		switch fd.Target {
		case "title":
			if utf8.RuneCountInString(v) > maxRequestTitle || strings.ContainsAny(v, "\r\n") {
				return nil, fd.Key + ": one line of at most 500 characters"
			}
			body["title"] = mustJSON(v)
		case "description":
			if utf8.RuneCountInString(v) > maxRequestText {
				return nil, fd.Key + ": at most 10000 characters"
			}
			body["description"] = mustJSON(v)
		case "priority":
			n, err := strconv.Atoi(v)
			if err != nil || n < 1 || n > 4 {
				return nil, fd.Key + ": a priority from 1 to 4"
			}
			body["priority"] = mustJSON(n)
		case "due", "deadline":
			if t, err := time.Parse("2006-01-02", v); err != nil || t.Format("2006-01-02") != v {
				return nil, fd.Key + `: a date "YYYY-MM-DD"`
			}
			if fd.Target == "due" {
				body["due"] = mustJSON(due{Date: v})
			} else {
				body["deadline"] = mustJSON(v)
			}
		default:
			id := strings.TrimPrefix(fd.Target, opsync.FieldTargetPrefix)
			raw := fieldInput(rawStr(lf.defs[id], "type"), v)
			if raw == nil {
				return nil, fd.Key + ": not a valid value"
			}
			if m := opsync.CheckFieldValue(lf.defs[id], raw); m != "" {
				return nil, fd.Key + ": " + m
			}
			custom[id] = raw
		}
	}
	if len(custom) > 0 {
		body["fields"] = mustJSON(custom)
	}
	return body, ""
}

// fieldInput reads a typed form value as a custom field value; nil when it
// can't be one.
func fieldInput(typ, v string) json.RawMessage {
	switch typ {
	case "number":
		n, err := strconv.ParseFloat(v, 64)
		if err != nil {
			return nil
		}
		return mustJSON(n)
	case "checkbox":
		switch v {
		case "true", "on", "1", "yes":
			return json.RawMessage("true")
		case "false", "off", "0", "no":
			return json.RawMessage("false")
		}
		return nil
	}
	return mustJSON(v)
}

// createRequest writes the request as ops by the link's creator from the
// device form:<form-id>, with the form's presets, and publishes its page. It
// reports whether the request was written.
func (s *Server) createRequest(w http.ResponseWriter, r *http.Request, lf liveForm, req opsync.Requester, body map[string]json.RawMessage) bool {
	ctx := r.Context()
	creator := lf.link.CreatedBy
	now := s.now().UnixMilli()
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
	body["requester"] = mustJSON(req)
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
	if _, err := s.applyAs(ctx, creator, device, deviceOps("task", id, body, s.opTS(), device)); err != nil {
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
	_, secret, err := s.auth.PublishTaskPage(ctx, u, auth.PublishInput{TaskID: id, Rights: "reply", Label: requestPageLabel, Request: true})
	if err != nil {
		s.internal(w, err)
		return true
	}
	s.submitted(w, r, lf, s.publicOrigin(r)+"/t/"+secret+"/"+requestPageLabel)
	return true
}

func truncateRunes(s string, n int) string {
	if utf8.RuneCountInString(s) <= n {
		return s
	}
	return string([]rune(s)[:n])
}

// requestReopenOps are the ops a requester's reply writes on its request: a
// request waiting on them, or resolved in the last 14 days, is open again, and
// a completed one is reopened with it (desk-forms D2). None otherwise.
func requestReopenOps(t opsync.Entity, now time.Time, ts int64, device string) []opsync.Op {
	status := idOf(t["request_status"])
	var done int64
	_ = json.Unmarshal(t["completed_at"], &done)
	switch {
	case status == opsync.RequestWaiting:
	case status == opsync.RequestResolved && (done == 0 || now.Sub(time.UnixMilli(done)) <= requestReopenDays*24*time.Hour):
	default:
		return nil
	}
	body := map[string]json.RawMessage{"request_status": mustJSON(opsync.RequestOpen)}
	if done > 0 {
		body["completed_at"], body["completed_by"] = json.RawMessage("null"), json.RawMessage("null")
	}
	return deviceOps("task", idOf(t["id"]), body, ts, device)
}
