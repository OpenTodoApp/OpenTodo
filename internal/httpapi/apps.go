package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"slices"

	"github.com/OpenTodoApp/opentodo/internal/mcpoauth"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// The person's apps of the OpenTodo family (OpenSpec change your-apps, design
// D3): each app reads the list for its row of icons and keeps its own address
// in it. The list is user_prefs.apps. Family's token is limited to one
// workspace, so the three routes are open to such tokens; the two writes set
// that one field, and only the calling token's entry in it. The addresses are
// never requested.

func (s *Server) registerAppsRoutes(mux *routes) {
	mux.handle("GET /api/v1/apps", signedIn.Workspaces(), s.listApps)
	mux.handle("PUT /api/v1/apps/self", signedIn.Workspaces().DemoDenied(), s.putOwnApp)
	mux.handle("DELETE /api/v1/apps/self", signedIn.Workspaces().DemoDenied(), s.deleteOwnApp)
}

type appView struct {
	App string `json:"app"`
	URL string `json:"url"`
}

// appViews is the list as an app shows it: OpenTodo first when the server
// knows its public address, then the entries that are neither removed nor unsound.
func (s *Server) appViews(list []opsync.App) map[string]any {
	out := []appView{}
	if o := s.cfg.Origin(); o != "" {
		out = append(out, appView{App: "opentodo", URL: o})
	}
	for _, a := range opsync.ShownApps(list) {
		out = append(out, appView{App: a.App, URL: a.URL})
	}
	return map[string]any{"apps": out}
}

func (s *Server) appsOf(ctx context.Context, uid string) (string, error) {
	prefs, err := s.sync.Get(ctx, uid, "user_prefs", "me")
	if err != nil || prefs == nil {
		return "", err
	}
	return opsync.StringOf(prefs["apps"]), nil
}

func (s *Server) listApps(w http.ResponseWriter, r *http.Request) {
	v, err := s.appsOf(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, s.appViews(opsync.ParseApps(v)))
}

func (s *Server) putOwnApp(w http.ResponseWriter, r *http.Request) {
	owner, ok := s.appOwner(w, r)
	if !ok {
		return
	}
	var in appView
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	list, ok := s.changeApps(w, r, func(list []opsync.App) ([]opsync.App, error) { return opsync.PutApp(list, in.App, in.URL, owner) })
	if ok {
		writeJSON(w, http.StatusOK, s.appViews(list))
	}
}

func (s *Server) deleteOwnApp(w http.ResponseWriter, r *http.Request) {
	owner, ok := s.appOwner(w, r)
	if !ok {
		return
	}
	if _, ok := s.changeApps(w, r, func(list []opsync.App) ([]opsync.App, error) { return opsync.DropApp(list, owner), nil }); ok {
		w.WriteHeader(http.StatusNoContent)
	}
}

// appOwner is whom the caller's entry belongs to: the calling token, or for a
// signed-in device its grant, because its access token is replaced every hour
// (device-sign-in D4). A browser session is refused (a person edits the list in
// Settings).
func (s *Server) appOwner(w http.ResponseWriter, r *http.Request) (string, bool) {
	t := tokenFrom(r.Context())
	if t.ID == "" {
		writeError(w, http.StatusForbidden, "token_required", "an app adds itself with its API token; in the browser use Settings → Integrations → Your apps")
		return "", false
	}
	g, err := s.mcpOAuth.DeviceGrantByToken(r.Context(), t.ID)
	if errors.Is(err, mcpoauth.ErrNotFound) {
		return t.ID, true
	}
	if err != nil {
		s.internal(w, err)
		return "", false
	}
	return g.ID, true
}

// changeApps writes what change makes of the caller's list, when it differs.
func (s *Server) changeApps(w http.ResponseWriter, r *http.Request, change func([]opsync.App) ([]opsync.App, error)) ([]opsync.App, bool) {
	ctx, uid := opsync.WithAppsWrite(r.Context()), userFrom(r.Context()).ID
	// Two apps that start together must not drop each other's entry.
	s.appsMu.Lock()
	defer s.appsMu.Unlock()
	old, err := s.appsOf(ctx, uid)
	if err != nil {
		s.internal(w, err)
		return nil, false
	}
	list, err := change(opsync.ParseApps(old))
	if errors.Is(err, opsync.ErrAppInvalid) || errors.Is(err, opsync.ErrAppsFull) {
		writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
		return nil, false
	}
	if err != nil {
		s.internal(w, err)
		return nil, false
	}
	if v := opsync.AppsString(list); v != opsync.AppsString(opsync.ParseApps(old)) {
		if _, ok := s.applyREST(w, ctx, uid, s.appsOps(v), "", nil); !ok {
			return nil, false
		}
	}
	return list, true
}

func (s *Server) appsOps(v string) []opsync.Op {
	return fieldOps("user_prefs", "me", map[string]json.RawMessage{"apps": mustJSON(v)}, s.opTS())
}

// dropAppOf takes the app of owner, a revoked token or the grant of an ended
// device, off its person's list. The owner is already gone, so a failure is
// logged and the person can remove the app in Settings.
func (s *Server) dropAppOf(ctx context.Context, uid, owner string) {
	s.appsMu.Lock()
	defer s.appsMu.Unlock()
	old, err := s.appsOf(ctx, uid)
	if err != nil {
		s.log.Warn("apps: dropping an entry", "err", err)
		return
	}
	list := opsync.ParseApps(old)
	left := opsync.DropApp(list, owner)
	if len(left) == len(list) {
		return
	}
	if _, err := s.applyAs(ctx, uid, serverDevice, s.appsOps(opsync.AppsString(left))); err != nil {
		s.log.Warn("apps: dropping an entry", "err", err)
	}
}

// endingDevices runs end, which ends signed-in devices of uid, all of them or
// the expired ones, and then takes the apps of those that are gone off the
// person's list (device-sign-in D4). Reading the devices never keeps end from
// running. For a deactivation, which freezes the list, dropEndedApps does it
// afterwards.
func (s *Server) endingDevices(ctx context.Context, uid string, end func() error) error {
	grants, err := s.mcpOAuth.DeviceGrantIDs(ctx, uid)
	if err != nil {
		s.log.Warn("apps: reading the devices about to end", "err", err)
	}
	if err := end(); err != nil {
		return err
	}
	if len(grants) == 0 {
		return nil
	}
	left, err := s.mcpOAuth.DeviceGrantIDs(ctx, uid)
	if err != nil {
		s.log.Warn("apps: reading the devices left", "err", err)
	}
	for _, id := range grants {
		if !slices.Contains(left, id) {
			s.dropAppOf(ctx, uid, id)
		}
	}
	return nil
}

// dropEndedApps takes every app that added itself off the list of a person
// whose account is active again: the deactivation ended the tokens and the
// devices those apps used, and froze the account's data, the list included.
func (s *Server) dropEndedApps(ctx context.Context, uid string) {
	list, err := s.appsOf(ctx, uid)
	if err != nil {
		s.log.Warn("apps: reading the list of a reactivated account", "err", err)
		return
	}
	for _, a := range opsync.ParseApps(list) {
		if a.By != "" {
			s.dropAppOf(ctx, uid, a.By)
		}
	}
}
