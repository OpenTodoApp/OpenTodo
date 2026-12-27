package httpapi

import (
	"cmp"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/auth"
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
	formMailsPerHour   = 20  // confirmation and received messages per form
	formConfirmsPerIP  = 5   // confirmations an hour per client address, all forms together
	formUploads        = 8   // submissions streaming files at once, server-wide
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
	// mail bounds the messages a form's visitors cause (confirmations and
	// received messages), so a form can't spend the server's mail.
	mail *rateLimiter
	// confirmIP bounds the confirmations one client address causes across all
	// forms, so a few addresses can't fill an owner's request mail.
	confirmIP *rateLimiter
	// uploads bounds the submissions streaming files to <data>/tmp at once.
	uploads chan struct{}
	// logo bounds a form's logo uploads per account (desk-form-look D2).
	logo *rateLimiter
	// pending holds the bytes of unconfirmed submissions' files being stored,
	// per form and per link creator, until their form_pending row counts them.
	pending *opsync.QuotaHolds
	// key signs a form page's load time; a restart asks open pages to reload.
	key []byte
}

func (s *Server) registerFormRoutes(mux *routes) {
	s.forms = formLimiters{
		create:    s.limit("form.create", 20, time.Hour),
		read:      s.limit("form.read", formLinkPerMinute, time.Minute),
		submit:    s.limit("form.submit", formSubmitsPerHour, time.Hour),
		daily:     s.limit("form.daily", formDailyCap, 24*time.Hour),
		addr:      s.limit("form.addr", formAddrPerMinute, time.Minute),
		mail:      s.limit("form.mail", formMailsPerHour, time.Hour),
		confirmIP: s.limit("form.confirm_ip", formConfirmsPerIP, time.Hour),
		uploads:   make(chan struct{}, formUploads),
		logo:      s.limit("form.logo", 30, time.Hour),
		key:       make([]byte, 32),
		pending:   &opsync.QuotaHolds{},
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
	// A form's logo (desk-form-look D2): its version is a form field, the picture a file.
	mux.handle("PUT /api/v1/forms/{id}/logo", manage, s.handlePutFormLogo)
	mux.handle("DELETE /api/v1/forms/{id}/logo", manage, s.handleDeleteFormLogo)
	mux.handle("GET /api/v1/form-logos/{id}", signedIn, s.handleMemberFormLogo)
	// A desk's forms, read-only: they are written as ops (desk-forms 4.1).
	mux.handle("GET /api/v1/projects/{id}/forms", signedIn, s.handleListForms)
	const why = "request forms, OpenSpec desk-forms: anyone with the link opens the form and submits a request; the secret in the address is the credential"
	mux.handle("GET /api/v1/forms/{token}", public(why).DemoDenied(), s.handleFormDefinition)
	mux.handle("POST /api/v1/forms/{token}/submit", public(why).DemoDenied(), s.handleFormSubmit)
	mux.handle("GET /api/v1/forms/{token}/logo", public(why).DemoDenied(), s.handleFormLogo)
	// The confirmation names no form: its secret finds the link (D5), so the
	// mailed link carries nothing a visitor sent.
	mux.handle("POST /api/v1/forms/confirm", public("request forms, OpenSpec desk-forms: a visitor confirms their submission with the secret mailed to them, which is the credential").DemoDenied(), s.handleFormConfirm)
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
	if slices.Contains(opsync.RequestStatuses, v) {
		return ""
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

// handleListForms lists a project's live forms in their order, for its
// members: {forms: [...]}, each with every stored field.
func (s *Server) handleListForms(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid, pid := userFrom(ctx).ID, r.PathValue("id")
	live, _, role, err := s.sync.ProjectStatus(ctx, uid, pid)
	if err != nil {
		s.internal(w, err)
		return
	}
	if !live || role == "" {
		writeError(w, http.StatusNotFound, "not_found", "project not found")
		return
	}
	all, err := s.sync.List(ctx, uid, "form", false)
	if err != nil {
		s.internal(w, err)
		return
	}
	forms := []opsync.Entity{}
	for _, f := range all {
		if idOf(f["project_id"]) == pid && !f.Deleted() {
			forms = append(forms, f)
		}
	}
	slices.SortStableFunc(forms, func(a, b opsync.Entity) int { return cmp.Compare(a.Number("position"), b.Number("position")) })
	writeJSON(w, http.StatusOK, map[string]any{"forms": forms})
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
	// An address that used up its guesses learns nothing, not even from a right one.
	if s.limiter.blocked(ip) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, try again later")
		return liveForm{}, false
	}
	l, err := s.auth.LookupFormLink(ctx, r.PathValue("token"))
	if errors.Is(err, auth.ErrFormLinkInvalid) {
		// Guessing links costs as much as guessing passwords.
		if !s.limiter.allow(ip) {
			writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts, try again later")
			return liveForm{}, false
		}
		return formInvalid(w)
	}
	if err != nil {
		s.internal(w, err)
		return liveForm{}, false
	}
	return s.openForm(w, r, l)
}

// formInvalid answers the one 404 of every unusable link.
func formInvalid(w http.ResponseWriter) (liveForm, bool) {
	writeError(w, http.StatusNotFound, "form_invalid", auth.ErrFormLinkInvalid.Error())
	return liveForm{}, false
}

// openForm runs the use-time checks of a resolved link: its own limit and
// usableForm. On failure it has answered and returns ok=false.
func (s *Server) openForm(w http.ResponseWriter, r *http.Request, l *auth.ResolvedFormLink) (liveForm, bool) {
	ctx := r.Context()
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
		return formInvalid(w)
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
	if !opsync.HasOptions(typ) {
		return typ, nil
	}
	// A multiple choice field is offered as a choice: the visitor picks one of
	// its options, a valid value of it (multiple-choice-fields).
	typ = "choice"
	var opts []string
	for o := range strings.SplitSeq(rawStr(d, "options"), "\n") {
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
	out := map[string]any{"name": lf.name, "fields": fields, "attachments": false, "files": nil,
		"confirmEmail": string(lf.form["confirm_email"]) == "true", "honeypot": formHoneypot, "stamp": s.formStamp(lf.link.ID, s.now())}
	// The form's look (desk-form-look D1): the logo as a version (its picture is
	// /api/v1/forms/{token}/logo), never a file name.
	out["logo"] = formLogoVersion(lf.form)
	out["brand"] = rawStr(lf.form, "brand")
	out["intro"] = rawStr(lf.form, "intro")
	out["accent"] = opsync.DecodeFormAccent(lf.form["accent"])
	if perFile, ok := s.formFileLimit(r.Context(), lf); ok {
		out["attachments"] = true
		out["files"] = map[string]any{"maxFiles": formMaxFiles, "maxFileBytes": perFile, "types": formFileExtensions()}
	}
	writeJSON(w, http.StatusOK, out)
}

// redirectURL is the form's redirect when it is an http(s) URL.
func redirectURL(f opsync.Entity) string {
	u := idOf(f["redirect_url"])
	if origin.ValidURL(u) {
		return u
	}
	return ""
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
