package httpapi

import (
	"context"
	"errors"
	"maps"
	"net/http"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/calfeed"
	"github.com/OpenTodoApp/opentodo/internal/calsync"
	"github.com/OpenTodoApp/opentodo/internal/syncscope"
)

// Calendar sync (OpenSpec change calendar-two-way): a user's own calendar
// account (CalDAV, Google or Microsoft) that receives their dated tasks as events and
// whose changes come back to the tasks. One owner switch, off by default,
// governs every route and the worker (design D1, D14).

// Hand-triggered discoveries and syncs share one window per user.
const (
	calsyncActionsPerHr = 12
	maxCalsyncName      = 200
	maxCalsyncUser      = 256
	maxCalsyncSecret    = 1024
	calsyncPanel        = "/settings/integrations/calendar-sync"
	calsyncCallback     = "/api/v1/calendar-sync/google/callback"
)

func (s *Server) registerCalendarSyncRoutes(mux *routes) {
	w := s.calsync
	s.calsyncLimiter = s.limit("calsync.action", calsyncActionsPerHr, time.Hour)
	s.calsyncEventLimiter = s.limit("calsync.event", eventWritesPerHr, time.Hour)
	gate := switchGate(s.calsyncOn, "calendar_sync_disabled", "the server owner has not enabled calendar sync")

	s.switchRoutes(mux, "/api/v1/settings/calendar-sync", switchRoute{sw: s.calsyncOn,
		get: signedIn.DemoDenied(), put: ownerOnly("manage the calendar sync setting").DemoDenied(),
		more: s.calsyncSettingExtra,
		after: func(_ context.Context, before, on bool) {
			if before != on {
				w.Changed()
			}
		}})
	mux.handle("GET /api/v1/settings/calendar-sync/google", ownerOnly("manage the Google client of calendar sync").DemoDenied(), s.handleGetGoogleClient)
	mux.handle("PUT /api/v1/settings/calendar-sync/google", ownerOnly("manage the Google client of calendar sync").Credential().DemoDenied(), s.handlePutGoogleClient)
	mux.handle("GET /api/v1/calendar-sync/connections", signedIn.DemoDenied(), gate(s.handleListCalendarConnections))
	mux.handle("POST /api/v1/calendar-sync/connections", signedIn.Recent().DemoDenied(), gate(s.handleCreateCalendarConnection))
	// One route, one policy: the handler asks for a fresh session when the body carries a password.
	mux.handle("PATCH /api/v1/calendar-sync/connections/{id}", signedIn.DemoDenied(), gate(s.handlePatchCalendarConnection))
	mux.handle("DELETE /api/v1/calendar-sync/connections/{id}", signedIn.DemoDenied(), gate(s.handleDeleteCalendarConnection))
	mux.handle("POST /api/v1/calendar-sync/connections/{id}/sync", signedIn.DemoDenied(), gate(s.handleSyncCalendarConnection))
	s.registerCalendarEventRoutes(mux, gate)
	mux.handle("POST /api/v1/calendar-sync/google/start", signedIn.Recent().DemoDenied(), gate(s.handleGoogleStart))
	mux.handle("GET "+calsyncCallback, signedIn.SessionOnly().DemoDenied(), gate(s.handleGoogleCallback))
	// Microsoft (outlook-calendar-sync, design D11).
	mux.handle("GET /api/v1/settings/calendar-sync/microsoft", ownerOnly("manage the Microsoft client of calendar sync").DemoDenied(), s.handleGetMicrosoftClient)
	mux.handle("PUT /api/v1/settings/calendar-sync/microsoft", ownerOnly("manage the Microsoft client of calendar sync").Credential().DemoDenied(), s.handlePutMicrosoftClient)
	mux.handle("POST /api/v1/calendar-sync/microsoft/start", signedIn.Recent().DemoDenied(), gate(s.handleMicrosoftStart))
	mux.handle("GET "+microsoftCallback, signedIn.SessionOnly().DemoDenied(), gate(s.handleMicrosoftCallback))
}

// calsyncSettingExtra tells every user whether Google and Microsoft can be connected.
func (s *Server) calsyncSettingExtra(r *http.Request) map[string]any {
	c, err := s.calsync.Google.Client(r.Context())
	m, merr := s.calsync.Microsoft.Client(r.Context())
	return map[string]any{"google": err == nil && c.Complete(), "microsoft": merr == nil && m.Complete(), "max_connections": calsync.MaxConnections}
}

// feedTasksFor is the task feed's selection in a connection's scope for the
// worker, outside a request.
func (s *Server) feedTasksFor(ctx context.Context, uid string, scope syncscope.Scope) ([]calfeed.FeedTask, error) {
	r, err := http.NewRequestWithContext(ctx, http.MethodGet, "/", nil)
	if err != nil {
		return nil, err
	}
	return s.dav.FeedTasksIn(r, uid, scope)
}

// googleRedirectURI is the callback address registered at Google (design D13).
func (s *Server) googleRedirectURI(r *http.Request) string {
	return s.publicOrigin(r) + calsyncCallback
}

func (s *Server) handleGetGoogleClient(w http.ResponseWriter, r *http.Request) {
	c, err := s.calsync.Google.Client(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"client_id": c.ID, "secret_set": c.Secret != "", "from_env": c.FromEnv, "redirect_uri": s.googleRedirectURI(r)})
}

func (s *Server) handlePutGoogleClient(w http.ResponseWriter, r *http.Request) {
	var in struct {
		ClientID     *string `json:"client_id"`
		ClientSecret *string `json:"client_secret"`
	}
	if err := readJSON(r, &in); err != nil || in.ClientID == nil {
		badBodyWith(w, err, "invalid_input", `body must be {"client_id": "...", "client_secret"?: "..."}`)
		return
	}
	if len(*in.ClientID) > maxCalsyncSecret || (in.ClientSecret != nil && len(*in.ClientSecret) > maxCalsyncSecret) {
		writeError(w, http.StatusBadRequest, "invalid_input", "the client id and secret are too long")
		return
	}
	if id := strings.TrimSpace(*in.ClientID); id != "" && !calsync.GoogleClientIDValid(id) {
		writeError(w, http.StatusBadRequest, "google_client_id_invalid", "this is not a Google client ID: it ends in .apps.googleusercontent.com")
		return
	}
	g := s.calsync.Google
	before, err := g.Client(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	if before.FromEnv {
		writeError(w, http.StatusConflict, "managed_by_environment", "OPENTODO_GOOGLE_CLIENT_ID and OPENTODO_GOOGLE_CLIENT_SECRET set the Google client on this server")
		return
	}
	if err := g.Save(r.Context(), *in.ClientID, in.ClientSecret); err != nil {
		s.internal(w, err)
		return
	}
	after, err := g.Client(r.Context())
	if err != nil {
		s.internal(w, err)
		return
	}
	if after.ID != before.ID || in.ClientSecret != nil {
		s.audit.Record(r.Context(), audit.SettingsChanged(userFrom(r.Context()).ID, "calendar_sync.google_client", boolText(before.Complete()), boolText(after.Complete())))
	}
	writeJSON(w, http.StatusOK, map[string]any{"client_id": after.ID, "secret_set": after.Secret != "", "from_env": false, "redirect_uri": s.googleRedirectURI(r)})
}

// calendarConnectionView is a connection as the API serves it: never the secret.
type calendarConnectionView struct {
	*calsync.Connection
	State       string `json:"state"`
	PasswordSet bool   `json:"password_set"`
	EventCount  int    `json:"event_count"`
	// ProjectCalendars matches projects (or Inboxes, by their calendar id) to
	// calendars of the connection (calsync-project-calendars); empty is one calendar.
	ProjectCalendars map[string]string `json:"project_calendars"`
	// CalendarColors are the colours the person chose, by calendar URL (GitHub issue #2180).
	CalendarColors map[string]string `json:"calendar_colors"`
}

func (s *Server) calendarViews(ctx context.Context, uid string, list []calsync.Connection) ([]calendarConnectionView, error) {
	keys := make([]string, len(list))
	for i := range list {
		keys[i] = list[i].ID
	}
	has, err := s.calsync.Secrets.Has(keys...)
	if err != nil {
		return nil, err
	}
	counts, err := s.calsync.Store.LinkCounts(ctx, uid)
	if err != nil {
		return nil, err
	}
	out := make([]calendarConnectionView, 0, len(list))
	for i := range list {
		c := &list[i]
		for j := range c.Calendars {
			// A calendar saved before capabilities serves them from read_only.
			caps := c.Calendars[j].CapsOf()
			c.Calendars[j].Caps = &caps
		}
		targets, err := s.calsync.Store.ProjectTargets(ctx, c.ID)
		if err != nil {
			return nil, err
		}
		colors, err := s.calsync.Store.CalendarColors(ctx, c.ID)
		if err != nil {
			return nil, err
		}
		out = append(out, calendarConnectionView{Connection: c, State: c.State(), PasswordSet: has[c.ID], EventCount: counts[c.ID], ProjectCalendars: targets, CalendarColors: colors})
	}
	return out, nil
}

func (s *Server) calendarView(ctx context.Context, uid, id string) (*calendarConnectionView, error) {
	c, err := s.calsync.Store.Get(ctx, uid, id)
	if err != nil {
		return nil, err
	}
	views, err := s.calendarViews(ctx, uid, []calsync.Connection{*c})
	if err != nil {
		return nil, err
	}
	return &views[0], nil
}

// writeCalendarView answers with one connection as stored now.
func (s *Server) writeCalendarView(w http.ResponseWriter, r *http.Request, status int, id string, extra map[string]any) {
	v, err := s.calendarView(r.Context(), userFrom(r.Context()).ID, id)
	if errors.Is(err, calsync.ErrNotFound) {
		writeError(w, http.StatusNotFound, "not_found", "calendar connection not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	out := map[string]any{"connection": v}
	maps.Copy(out, extra)
	writeJSON(w, status, out)
}

func (s *Server) handleListCalendarConnections(w http.ResponseWriter, r *http.Request) {
	uid := userFrom(r.Context()).ID
	list, err := s.calsync.Store.List(r.Context(), uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	views, err := s.calendarViews(r.Context(), uid, list)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"connections": views})
}
