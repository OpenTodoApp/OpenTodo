package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"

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
	tok, ok := s.appToken(w, r)
	if !ok {
		return
	}
	var in appView
	if err := readJSON(r, &in); err != nil {
		badBody(w, err)
		return
	}
	list, ok := s.changeApps(w, r, func(list []opsync.App) ([]opsync.App, error) { return opsync.PutApp(list, in.App, in.URL, tok) })
	if ok {
		writeJSON(w, http.StatusOK, s.appViews(list))
	}
}

func (s *Server) deleteOwnApp(w http.ResponseWriter, r *http.Request) {
	tok, ok := s.appToken(w, r)
	if !ok {
		return
	}
	if _, ok := s.changeApps(w, r, func(list []opsync.App) ([]opsync.App, error) { return opsync.DropApp(list, tok), nil }); ok {
		w.WriteHeader(http.StatusNoContent)
	}
}

// appToken is the id of the calling token: an entry belongs to one, so a
// browser session is refused (a person edits the list in Settings).
func (s *Server) appToken(w http.ResponseWriter, r *http.Request) (string, bool) {
	if t := tokenFrom(r.Context()); t.ID != "" {
		return t.ID, true
	}
	writeError(w, http.StatusForbidden, "token_required", "an app adds itself with its API token; in the browser use Settings → Integrations → Your apps")
	return "", false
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

// dropAppOfToken takes the app of a revoked token off its person's list. The
// token is already gone, so a failure is logged and the person can remove the
// app in Settings.
func (s *Server) dropAppOfToken(ctx context.Context, uid, tokenID string) {
	s.appsMu.Lock()
	defer s.appsMu.Unlock()
	old, err := s.appsOf(ctx, uid)
	if err != nil {
		s.log.Warn("apps of a revoked token", "err", err)
		return
	}
	list := opsync.ParseApps(old)
	left := opsync.DropApp(list, tokenID)
	if len(left) == len(list) {
		return
	}
	if _, err := s.applyAs(ctx, uid, serverDevice, s.appsOps(opsync.AppsString(left))); err != nil {
		s.log.Warn("apps of a revoked token", "err", err)
	}
}
