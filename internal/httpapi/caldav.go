package httpapi

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/auth"
	"github.com/OpenTodoApp/opentodo/internal/httpapi/davroutes"
	"github.com/OpenTodoApp/opentodo/internal/syncscope"
)

// CalDAV (OpenSpec change `caldav`): app-password routes and the owner toggle
// here; the /dav/ endpoint is the route package internal/httpapi/davroutes.

func (s *Server) registerCaldavRoutes(mux *routes) {
	mux.handle("GET /api/v1/app-passwords", signedIn, s.handleListAppPasswords)
	mux.handle("POST /api/v1/app-passwords", signedIn.Sensitive().DemoDenied(), s.handleCreateAppPassword)
	mux.handle("PATCH /api/v1/app-passwords/{id}", signedIn.Sensitive().DemoDenied(), s.handlePatchAppPassword)
	mux.handle("DELETE /api/v1/app-passwords/{id}", signedIn.DemoDenied(), s.handleRevokeAppPassword)
	// Every signed-in user learns whether the endpoint is on and where it is, so
	// the Settings screen can show setup instructions; only the owner may change it.
	s.switchRoutes(mux, "/api/v1/settings/caldav", switchRoute{sw: s.caldavOn,
		get: signedIn, put: ownerOnly("manage the CalDAV setting").DemoDenied(),
		more: func(r *http.Request) map[string]any {
			body := s.caldavSettingBody(r)
			// Tells the Settings screen why the endpoint refuses this account (OpenSpec `e2ee`).
			body["encryption"] = s.encryptionStatus(r.Context(), userFrom(r.Context()).ID).Enabled
			return body
		},
		putMore: s.caldavSettingBody})
	// Push to calendar apps (caldav-push D1): the owner's choice, read by every user.
	s.switchRoutes(mux, "/api/v1/settings/caldav/push", switchRoute{sw: s.caldavPushOn,
		get: signedIn, put: ownerOnly("manage push to calendar apps").DemoDenied(),
		more: func(*http.Request) map[string]any { return map[string]any{"available": s.push != nil} }})
	s.dav.Register(mux)
}

// davPushDeps is push to calendar apps on the CalDAV endpoint: off without web
// push (no VAPID key) and on a demo instance, where the switch is fixed off.
func (s *Server) davPushDeps() davroutes.PushDeps {
	if s.set.DavPush == nil || s.push == nil {
		return davroutes.PushDeps{}
	}
	return davroutes.PushDeps{On: s.caldavPushOn, Store: s.set.DavPush.Store,
		VAPIDKey: func() (string, error) {
			k, err := s.push.Keys()
			if err != nil {
				return "", err
			}
			return k.PublicKey(), nil
		},
		CheckTarget:   s.hooks.CheckTarget,
		AllowRegister: s.limit("dav-push", 30, time.Hour).allow}
}

// caldavURL is the address clients are configured with.
func (s *Server) caldavURL(r *http.Request) string { return s.publicOrigin(r) + "/dav/" }

func (s *Server) caldavSettingBody(r *http.Request) map[string]any {
	return map[string]any{"url": s.caldavURL(r), "secure": strings.HasPrefix(s.caldavURL(r), "https://")}
}

func (s *Server) handleListAppPasswords(w http.ResponseWriter, r *http.Request) {
	list, err := s.auth.ListAppPasswords(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"appPasswords": list})
}

func (s *Server) handleCreateAppPassword(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Name  string           `json:"name"`
		Scope *syncscope.Scope `json:"scope"`
		// Events shows the calendars as events, not to-dos (caldav-events).
		Events bool `json:"events"`
		// Contacts serves the user's people as an address book instead (people-on-phone).
		Contacts bool `json:"contacts"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	scope, ok := scopeOf(w, in.Scope)
	if !ok {
		return
	}
	// CalDAV clients need plaintext titles (OpenSpec `e2ee`): refused while the
	// account encrypts its content, see handleDAV.
	if s.refuseIfEncrypted(w, r, "CalDAV is not available for accounts with end-to-end encryption") {
		return
	}
	if in.Contacts && (in.Events || !scope.IsAll()) {
		writeFieldError(w, "contacts", "an app password for contacts has no lists and no events")
		return
	}
	create := func(ctx context.Context, userID, name string) (*auth.AppPassword, string, error) {
		return s.auth.CreateAppPasswordAs(ctx, userID, name, scope, in.Events)
	}
	if in.Contacts {
		create = s.auth.CreateContactsPassword
	}
	p, plain, err := create(r.Context(), userFrom(r.Context()).ID, in.Name)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"appPassword": p, "secret": plain})
}

// scopeOf normalizes a scope from a request body (absent: the whole account);
// it answers 400 invalid_input itself for a scope it refuses.
func scopeOf(w http.ResponseWriter, in *syncscope.Scope) (syncscope.Scope, bool) {
	if in == nil {
		return syncscope.Everything(), true
	}
	scope, err := syncscope.Normalize(*in)
	if err != nil {
		writeFieldError(w, "scope", fmt.Sprintf("choose all, only or except with at most %d workspaces, projects and Inboxes", syncscope.MaxItems))
		return scope, false
	}
	return scope, true
}

// handlePatchAppPassword changes the scope of a live app password (sync-scope).
func (s *Server) handlePatchAppPassword(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Scope *syncscope.Scope `json:"scope"`
	}
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	if in.Scope == nil {
		writeFieldError(w, "scope", "send the scope")
		return
	}
	scope, ok := scopeOf(w, in.Scope)
	if !ok {
		return
	}
	p, err := s.auth.SetAppPasswordScope(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"), scope)
	if errors.Is(err, auth.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "app password not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"appPassword": p})
}

func (s *Server) handleRevokeAppPassword(w http.ResponseWriter, r *http.Request) {
	if s.deviceRefused(w, r) {
		return
	}
	err := s.auth.RevokeAppPassword(r.Context(), userFrom(r.Context()).ID, r.PathValue("id"))
	if errors.Is(err, auth.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "app password not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
