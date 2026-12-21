package httpapi

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/audit"
	"github.com/OpenTodoApp/opentodo/internal/calfeed"
	"github.com/OpenTodoApp/opentodo/internal/calsync"
	"github.com/OpenTodoApp/opentodo/internal/freetime"
	ob "github.com/OpenTodoApp/opentodo/internal/outbound"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// Calendar feeds (OpenSpec change calendar-feeds): subscriptions to other
// calendars shown in Day and Week, and the user's tasks as a calendar feed. One
// owner switch, off by default, governs both (design D1).

// Request limits (design D5, D7).
const (
	maxEventDays      = 92
	feedFetchesPerHr  = 60
	handFetchesPerHr  = 12
	feedCacheSeconds  = 900
	maxSubscriptionNm = 200
)

func (s *Server) registerCalendarFeedRoutes(mux *routes) {
	s.calFetchLimiter = s.limit("calfeed.fetch", handFetchesPerHr, time.Hour)
	s.feedLimiter = s.limit("calfeed.feed", feedFetchesPerHr, time.Hour)

	s.switchRoutes(mux, "/api/v1/settings/calendar-feeds", switchRoute{sw: s.calFeedsOn,
		get: signedIn.DemoDenied(), put: ownerOnly("manage the calendar feeds setting").DemoDenied()})
	mux.handle("GET /api/v1/calendar-feeds/subscriptions", signedIn.DemoDenied().Workspaces(), s.feedsGate(s.handleListSubscriptions))
	mux.handle("POST /api/v1/calendar-feeds/subscriptions", signedIn.DemoDenied().Workspaces(), s.feedsGate(s.handleCreateSubscription))
	mux.handle("PATCH /api/v1/calendar-feeds/subscriptions/{id}", signedIn.DemoDenied().Workspaces(), s.feedsGate(s.handlePatchSubscription))
	mux.handle("DELETE /api/v1/calendar-feeds/subscriptions/{id}", signedIn.DemoDenied().Workspaces(), s.feedsGate(s.handleDeleteSubscription))
	mux.handle("POST /api/v1/calendar-feeds/subscriptions/{id}/refresh", signedIn.DemoDenied().Workspaces(), s.feedsGate(s.handleRefreshSubscription))
	mux.handle("GET /api/v1/calendar-feeds/events", signedIn.DemoDenied().Workspaces(), s.eventsGate(s.handleCalendarEvents))
	mux.handle("PUT /api/v1/calendar-feeds/subscriptions/{id}/occurrences", signedIn.DemoDenied(), s.feedsGate(s.handleUploadOccurrences))
	mux.handle("GET /api/v1/calendar-feeds/feed", signedIn.DemoDenied(), s.feedsGate(s.handleGetFeed))
	mux.handle("POST /api/v1/calendar-feeds/feed", signedIn.Recent().DemoDenied(), s.feedsGate(s.handleRotateFeed))
	mux.handle("PATCH /api/v1/calendar-feeds/feed", signedIn.DemoDenied(), s.feedsGate(s.handlePatchFeed))
	mux.handle("DELETE /api/v1/calendar-feeds/feed", signedIn.DemoDenied(), s.feedsGate(s.handleRevokeFeed))
	mux.handle("GET /feeds/{secret}/tasks.ics", public("calendar apps authenticate with the secret in the address").DemoDenied(), s.handleTaskFeed)
}

// eventsGate lets the events route answer while calendar feeds or calendar
// sync is on (calendar-two-way D10), else 404 feeds_disabled.
func (s *Server) eventsGate(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !s.calFeedsOn.On(r.Context()) && !s.calsyncOn.On(r.Context()) {
			writeError(w, http.StatusNotFound, "feeds_disabled", "calendar feeds are not enabled")
			return
		}
		next(w, r)
	}
}

// feedsGate answers 404 feeds_disabled while the owner switch is off.
func (s *Server) feedsGate(next http.HandlerFunc) http.HandlerFunc {
	return switchGate(s.calFeedsOn, "feeds_disabled", "calendar feeds are not enabled")(next)
}

// calReader is who reads calendars in a request: the account, limited to the
// token's workspaces when it has a limit (workspace-calendars D4).
func calReader(ctx context.Context) calfeed.Reader {
	return calfeed.Reader{UserID: userFrom(ctx).ID, Workspaces: opsync.ReachWorkspaces(ctx)}
}

// subscriptionError answers what went wrong with one subscription.
func (s *Server) subscriptionError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, calfeed.ErrNotFound):
		writeError(w, http.StatusNotFound, "not_found", "calendar subscription not found")
	case errors.Is(err, calfeed.ErrNotYours):
		writeError(w, http.StatusForbidden, "forbidden", "only the person who added this calendar can change it")
	case errors.Is(err, calfeed.ErrWorkspace):
		writeError(w, http.StatusNotFound, "not_found", "workspace not found")
	case errors.Is(err, calfeed.ErrLimit):
		writeError(w, http.StatusBadRequest, "limit_reached", fmt.Sprintf("you can subscribe to at most %d calendars", calfeed.MaxSubscriptions))
	default:
		s.internal(w, err)
	}
}

// subscriptionReaders lists who reads a subscription now, for tellReaders.
func (s *Server) subscriptionReaders(ctx context.Context, id string) []string {
	ids, err := s.calWorker.Store.Audience(ctx, id)
	if err != nil {
		s.log.Error("calendar feeds: readers", "err", err)
	}
	return ids
}

// tellReaders wakes the devices of the people who read a subscription before
// or after a change of it (workspace-calendars D7).
func (s *Server) tellReaders(lists ...[]string) {
	told := map[string]bool{}
	for _, list := range lists {
		for _, id := range list {
			if !told[id] {
				told[id] = true
				s.sync.Notifier().NotifyCalendar(id)
			}
		}
	}
}

func (s *Server) handleListSubscriptions(w http.ResponseWriter, r *http.Request) {
	list, err := s.calWorker.Store.List(r.Context(), calReader(r.Context()))
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"subscriptions": list})
}

type subscriptionInput struct {
	URL     *string `json:"url"`
	Name    *string `json:"name"`
	Color   *string `json:"color"`
	Enabled *bool   `json:"enabled"`
	// WorkspaceID shares the calendar with a workspace; null shares it with nobody.
	WorkspaceID optionalString `json:"workspaceId"`
	// Device, BusyOnly and StoppedReason are for a device subscription
	// (device-calendars D1, D4, D7).
	Device        *deviceInput `json:"device"`
	BusyOnly      *bool        `json:"busyOnly"`
	StoppedReason *string      `json:"stoppedReason"`
}

// optionalString tells an absent field (Set false) from null (Value "").
type optionalString struct {
	Set   bool
	Value string
}

func (o *optionalString) UnmarshalJSON(b []byte) error {
	o.Set = true
	var v *string
	if err := json.Unmarshal(b, &v); err != nil {
		return err
	}
	if v != nil {
		o.Value = *v
	}
	return nil
}

// deviceInput names the device that uploads a calendar and its id for it.
type deviceInput struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	CalendarID string `json:"calendarId"`
}

// Stop reasons a device sets on its own subscriptions (device-calendars D7).
var deviceStopReasons = map[string]bool{"": true, "device_access": true, "device_calendar_gone": true}

// checkSubscriptionURL normalises and checks an address: webcal is https, the
// outbound URL rules apply, and the host must not be a private target unless
// the owner allows them (the webhooks setting).
func (s *Server) checkSubscriptionURL(ctx context.Context, raw string) (string, string, string) {
	u, err := calfeed.FetchURL(raw)
	if err != nil {
		return "", "invalid_input", strings.TrimPrefix(err.Error(), ob.ErrBadURL.Error()+": ")
	}
	parsed, _ := url.Parse(u)
	allow := func(context.Context) bool { return false }
	if s.hooks != nil {
		allow = s.hooks.AllowPrivate
	}
	d := &ob.Dialer{Resolver: net.DefaultResolver, AllowPrivate: allow}
	if _, err := d.Allowed(ctx, parsed.Hostname()); errors.Is(err, ob.ErrPrivateTarget) {
		return "", "private_target", "this address is on a private network; the server owner can allow private targets in Settings → Integrations → Webhooks"
	}
	return u, "", ""
}

func (s *Server) handleCreateSubscription(w http.ResponseWriter, r *http.Request) {
	reader := calReader(r.Context())
	uid := reader.UserID
	var in subscriptionInput
	if err := readJSON(r, &in); err != nil || (in.URL == nil) == (in.Device == nil) {
		badBodyWith(w, err, "invalid_input", `body must be {"url": "..."} or {"device": {"id", "name", "calendarId"}}, with "name"?, "color"? and "workspaceId"?`)
		return
	}
	if !reader.Reaches(in.WorkspaceID.Value) {
		writeSharedOnly(w)
		return
	}
	if in.Device != nil {
		s.createDeviceSubscription(w, r, uid, in)
		return
	}
	target, code, msg := s.checkSubscriptionURL(r.Context(), *in.URL)
	if code != "" {
		writeError(w, http.StatusBadRequest, code, msg)
		return
	}
	name, color := trimTo(in.Name, maxSubscriptionNm), trimTo(in.Color, 32)
	if !s.calFetchLimiter.allow(uid) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many calendar fetches; try again later")
		return
	}
	sub, err := s.calWorker.Store.Create(r.Context(), uid, target, name, color, in.WorkspaceID.Value)
	if err != nil {
		s.subscriptionError(w, err)
		return
	}
	sub = s.fetchNow(r.Context(), sub)
	if in.WorkspaceID.Value != "" {
		s.tellReaders(s.subscriptionReaders(r.Context(), sub.ID))
	}
	writeJSON(w, http.StatusCreated, map[string]any{"subscription": sub})
}

// writeSharedOnly refuses a token limited to workspaces that would keep or take
// a calendar out of them.
func writeSharedOnly(w http.ResponseWriter) {
	writeError(w, http.StatusForbidden, "token_restricted", "this token is limited to chosen workspaces; share the calendar with one of them (workspaceId)")
}

// createDeviceSubscription adds a calendar a device uploads (device-calendars
// D1): nothing is fetched, and the same calendar from the same device returns
// the existing subscription.
func (s *Server) createDeviceSubscription(w http.ResponseWriter, r *http.Request, uid string, in subscriptionInput) {
	d := in.Device
	for field, v := range map[string]string{"device.id": d.ID, "device.calendarId": d.CalendarID} {
		if v = strings.TrimSpace(v); v == "" || len(v) > 1024 {
			writeError(w, http.StatusBadRequest, "invalid_input", field+" is required, at most 1024 characters")
			return
		}
	}
	if len(d.Name) > 100 || (in.Name != nil && len(*in.Name) > 100) {
		writeError(w, http.StatusBadRequest, "invalid_input", "name: at most 100 characters")
		return
	}
	dev := calfeed.Device{ID: d.ID, Name: strings.TrimSpace(d.Name), CalendarID: d.CalendarID, BusyOnly: in.BusyOnly != nil && *in.BusyOnly}
	sub, created, err := s.calWorker.Store.CreateDevice(r.Context(), uid, trimTo(in.Name, maxSubscriptionNm), trimTo(in.Color, 32), in.WorkspaceID.Value, dev)
	if err != nil {
		s.subscriptionError(w, err)
		return
	}
	status := http.StatusOK
	if created {
		status = http.StatusCreated
	}
	writeJSON(w, status, map[string]any{"subscription": sub})
}

// handleUploadOccurrences replaces a device subscription's occurrences with
// what the device read (device-calendars D2, D3). The body names the device,
// so a second device of the same account cannot overwrite the first's copy.
func (s *Server) handleUploadOccurrences(w http.ResponseWriter, r *http.Request) {
	uid := userFrom(r.Context()).ID
	var in struct {
		DeviceID string `json:"deviceId"`
		calfeed.Upload
	}
	if err := readJSONLimit(r, &in, calfeed.MaxUploadBytes); err != nil {
		badBodyWith(w, err, "invalid_input", `body must be {"deviceId", "from", "to", "hash", "occurrences": [...]}`)
		return
	}
	changed, err := s.calWorker.Store.ReplaceWindow(r.Context(), uid, r.PathValue("id"), in.DeviceID, &in.Upload)
	if ue, ok := errors.AsType[*calfeed.UploadError](err); ok {
		writeError(w, http.StatusBadRequest, "invalid_input", ue.Error())
		return
	}
	switch {
	case errors.Is(err, calfeed.ErrNotFound), errors.Is(err, calfeed.ErrNotYours):
		s.subscriptionError(w, err)
		return
	case errors.Is(err, calfeed.ErrNotDevice):
		writeError(w, http.StatusConflict, "conflict", "only an enabled calendar from a device takes uploads")
		return
	case errors.Is(err, calfeed.ErrWrongDevice):
		writeError(w, http.StatusConflict, "conflict", "another device uploads this calendar")
		return
	case err != nil:
		s.internal(w, err)
		return
	}
	if changed { // everyone who reads it: the owner and a shared workspace
		s.tellReaders(s.subscriptionReaders(r.Context(), r.PathValue("id")))
	}
	sub, err := s.calWorker.Store.Get(r.Context(), calfeed.Reader{UserID: uid}, r.PathValue("id"))
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"subscription": sub, "changed": changed})
}

// fetchNow runs one inline fetch and returns the subscription as stored after it.
func (s *Server) fetchNow(ctx context.Context, sub *calfeed.Subscription) *calfeed.Subscription {
	_, _ = s.calWorker.Refresh(ctx, sub)
	if fresh, err := s.calWorker.Store.Get(ctx, calfeed.Reader{UserID: sub.UserID}, sub.ID); err == nil {
		return fresh
	}
	return sub
}

func trimTo(p *string, n int) string {
	if p == nil {
		return ""
	}
	return textutil.Truncate(strings.TrimSpace(*p), n)
}

func (s *Server) handlePatchSubscription(w http.ResponseWriter, r *http.Request) {
	reader, id := calReader(r.Context()), r.PathValue("id")
	uid := reader.UserID
	var in subscriptionInput
	if err := readJSON(r, &in); err != nil {
		badBodyWith(w, err, "invalid_input", "body must be a JSON object")
		return
	}
	// Before the address is looked up or a fetch is counted.
	cur, err := s.calWorker.Store.Own(r.Context(), reader, id)
	if err != nil {
		s.subscriptionError(w, err)
		return
	}
	if in.WorkspaceID.Set && !reader.Reaches(in.WorkspaceID.Value) {
		writeSharedOnly(w)
		return
	}
	if in.StoppedReason != nil && !deviceStopReasons[*in.StoppedReason] {
		writeError(w, http.StatusBadRequest, "invalid_input", "stoppedReason must be device_access, device_calendar_gone or empty")
		return
	}
	device := cur.Source == calfeed.SourceDevice
	if (in.URL != nil && device) || (!device && (in.BusyOnly != nil || in.StoppedReason != nil)) {
		writeError(w, http.StatusBadRequest, "invalid_input", "url applies to a calendar address, busyOnly and stoppedReason to a calendar from a device")
		return
	}
	p := calfeed.Patch{Enabled: in.Enabled, BusyOnly: in.BusyOnly, StoppedReason: in.StoppedReason}
	if in.URL != nil {
		target, code, msg := s.checkSubscriptionURL(r.Context(), *in.URL)
		if code != "" {
			writeError(w, http.StatusBadRequest, code, msg)
			return
		}
		if !s.calFetchLimiter.allow(uid) {
			writeError(w, http.StatusTooManyRequests, "rate_limited", "too many calendar fetches; try again later")
			return
		}
		p.URL = &target
	}
	if in.Name != nil {
		v := trimTo(in.Name, maxSubscriptionNm)
		p.Name = &v
	}
	if in.Color != nil {
		v := trimTo(in.Color, 32)
		p.Color = &v
	}
	if in.WorkspaceID.Set {
		p.WorkspaceID = &in.WorkspaceID.Value
	}
	before := s.subscriptionReaders(r.Context(), id)
	sub, err := s.calWorker.Store.Update(r.Context(), reader, id, p)
	if err != nil {
		s.subscriptionError(w, err)
		return
	}
	if p.URL != nil {
		sub = s.fetchNow(r.Context(), sub)
	}
	s.tellReaders(before, s.subscriptionReaders(r.Context(), id))
	writeJSON(w, http.StatusOK, map[string]any{"subscription": sub})
}

func (s *Server) handleDeleteSubscription(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	before := s.subscriptionReaders(r.Context(), id)
	if err := s.calWorker.Store.Delete(r.Context(), calReader(r.Context()), id); err != nil {
		s.subscriptionError(w, err)
		return
	}
	s.tellReaders(before)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleRefreshSubscription(w http.ResponseWriter, r *http.Request) {
	uid := userFrom(r.Context()).ID
	sub, err := s.calWorker.Store.Own(r.Context(), calReader(r.Context()), r.PathValue("id"))
	if err != nil {
		s.subscriptionError(w, err)
		return
	}
	if !s.calFetchLimiter.allow(uid) {
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many calendar fetches; try again later")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"subscription": s.fetchNow(r.Context(), sub)})
}

func (s *Server) handleCalendarEvents(w http.ResponseWriter, r *http.Request) {
	from, to := r.URL.Query().Get("from"), r.URL.Query().Get("to")
	f, err1 := time.Parse("2006-01-02", from)
	t, err2 := time.Parse("2006-01-02", to)
	if err1 != nil || err2 != nil || t.Before(f) {
		writeError(w, http.StatusBadRequest, "invalid_input", "from and to must be dates YYYY-MM-DD, from not after to")
		return
	}
	if int(t.Sub(f).Hours()/24)+1 > maxEventDays {
		writeError(w, http.StatusBadRequest, "invalid_input", fmt.Sprintf("ask for at most %d days at a time", maxEventDays))
		return
	}
	uid := userFrom(r.Context()).ID
	// Connected calendars (calendar-two-way D10) are served while calendar sync
	// is on, the user's subscriptions while calendar feeds are.
	// A token limited to workspaces reaches only what is shared with them, never
	// a connected calendar (workspace-calendars D4).
	reader := calReader(r.Context())
	feeds, managed := s.calFeedsOn.On(r.Context()), s.calsyncOn.On(r.Context()) && !reader.Limited()
	events, err := s.calWorker.Store.EventsOf(r.Context(), reader, from, to, feeds, managed)
	if err != nil {
		s.internal(w, err)
		return
	}
	subs, own := []calfeed.Subscription{}, 0
	if feeds {
		if subs, err = s.calWorker.Store.List(r.Context(), reader); err != nil {
			s.internal(w, err)
			return
		}
		own = len(subs)
	}
	if managed {
		more, err := s.calWorker.Store.Managed(r.Context(), uid)
		if err != nil {
			s.internal(w, err)
			return
		}
		subs = append(subs, more...)
	}
	managedInfo, err := s.decorateManaged(r.Context(), uid, events, managed)
	if err != nil {
		s.internal(w, err)
		return
	}
	type subInfo struct {
		ID            string `json:"id"`
		Name          string `json:"name"`
		Color         string `json:"color"`
		Enabled       bool   `json:"enabled"`
		LastSuccessAt *int64 `json:"lastSuccessAt"`
		// WorkspaceID is the workspace it is shared with, if any, and Mine whether
		// the caller added it.
		WorkspaceID *string `json:"workspaceId"`
		Mine        bool    `json:"mine"`
		// Managed is a calendar sync connection's calendar, not a subscription.
		Managed bool `json:"managed,omitempty"`
		// Source, DeviceName and BusyOnly say a device uploads the calendar
		// (device-calendars D8), for the staleness note and "Busy".
		Source     string `json:"source,omitempty"`
		DeviceName string `json:"deviceName,omitempty"`
		BusyOnly   bool   `json:"busyOnly,omitempty"`
		*managedSub
	}
	info := []subInfo{}
	for i, sub := range subs {
		si := subInfo{ID: sub.ID, Name: sub.Name, Color: sub.Color, Enabled: sub.Enabled, LastSuccessAt: sub.LastSuccessAt,
			WorkspaceID: sub.WorkspaceID, Mine: sub.Mine || i >= own, Managed: i >= own, managedSub: managedInfo[sub.ID]}
		if sub.Source == calfeed.SourceDevice {
			si.Source, si.DeviceName, si.BusyOnly = sub.Source, sub.DeviceName, sub.BusyOnly
		}
		info = append(info, si)
	}
	writeJSON(w, http.StatusOK, map[string]any{"events": events, "subscriptions": info})
}

// managedSub is what the events route adds to a connected calendar's
// subscription entry (calendar-event-edits D4).
type managedSub struct {
	ConnectionID string       `json:"connectionId"`
	CalendarURL  string       `json:"calendarUrl"`
	Caps         calsync.Caps `json:"caps"`
	EditEvents   bool         `json:"editEvents"`
	// SyncState is the connection's state while it is failed, reconnect or
	// stopped, with its name and last success, so the calendar views say so
	// (calsync-health-in-views).
	SyncState      string `json:"syncState,omitempty"`
	ConnectionName string `json:"connectionName"`
	SyncedAt       *int64 `json:"syncedAt"`
}

// troubled is a connection's state when it needs the person's attention.
func troubled(c *calsync.Connection) string {
	switch st := c.State(); st {
	case calsync.StateFailed, calsync.StateReconnect, calsync.StateStopped:
		return st
	}
	return ""
}

// decorateManaged sets rev, access and changedBy on the events of connected
// calendars and returns their subscriptions' connection and capabilities.
func (s *Server) decorateManaged(ctx context.Context, uid string, events []calfeed.EventRow, managed bool) (map[string]*managedSub, error) {
	out := map[string]*managedSub{}
	if !managed {
		return out, nil
	}
	conns, err := s.calsync.Store.List(ctx, uid)
	if err != nil {
		return nil, err
	}
	for i := range conns {
		c := &conns[i]
		m, err := s.calWorker.Store.ManagedOf(ctx, c.ID)
		if err != nil {
			return nil, err
		}
		for url, mc := range m {
			caps := calsync.Caps{}
			if cal := c.Calendar(url); cal != nil {
				caps = cal.CapsOf()
			}
			out[mc.SubscriptionID] = &managedSub{ConnectionID: c.ID, CalendarURL: url, Caps: caps, EditEvents: c.EditEvents,
				SyncState: troubled(c), ConnectionName: c.Name, SyncedAt: c.LastSuccessAt}
		}
	}
	rows := make([]*calfeed.EventRow, len(events))
	for i := range events {
		rows[i] = &events[i]
	}
	calsync.Decorate(rows, conns)
	return out, nil
}

func (s *Server) handleGetFeed(w http.ResponseWriter, r *http.Request) {
	f, err := s.calWorker.Store.Feed(r.Context(), userFrom(r.Context()).ID)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"feed": f})
}

func (s *Server) handleRotateFeed(w http.ResponseWriter, r *http.Request) {
	uid := userFrom(r.Context()).ID
	had, err := s.calWorker.Store.Feed(r.Context(), uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	secret, f, err := s.calWorker.Store.RotateFeed(r.Context(), uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	if had != nil {
		s.audit.Record(r.Context(), audit.CalendarFeedRotated(uid))
	} else {
		s.audit.Record(r.Context(), audit.CalendarFeedCreated(uid))
	}
	writeJSON(w, http.StatusCreated, map[string]any{"feed": f, "url": s.publicOrigin(r) + "/feeds/" + secret + "/tasks.ics"})
}

// handlePatchFeed changes what the task feed holds: {includeHabits}
// (feed-without-habits). 404 while there is no feed URL.
func (s *Server) handlePatchFeed(w http.ResponseWriter, r *http.Request) {
	uid := userFrom(r.Context()).ID
	var body struct {
		IncludeHabits *bool `json:"includeHabits"`
	}
	if err := readJSON(r, &body); err != nil || body.IncludeHabits == nil {
		writeErrorWith(w, http.StatusBadRequest, "invalid_input", "includeHabits must be true or false", map[string]any{"field": "includeHabits"})
		return
	}
	f, err := s.calWorker.Store.Feed(r.Context(), uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	if f == nil {
		writeError(w, http.StatusNotFound, "not_found", "there is no feed URL")
		return
	}
	if err := s.calWorker.Store.SetFeedIncludesHabits(r.Context(), uid, *body.IncludeHabits); err != nil {
		s.internal(w, err)
		return
	}
	f.IncludeHabits = *body.IncludeHabits
	writeJSON(w, http.StatusOK, map[string]any{"feed": f})
}

func (s *Server) handleRevokeFeed(w http.ResponseWriter, r *http.Request) {
	uid := userFrom(r.Context()).ID
	ok, err := s.calWorker.Store.RevokeFeed(r.Context(), uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	if !ok {
		writeError(w, http.StatusNotFound, "not_found", "there is no feed URL to revoke")
		return
	}
	s.audit.Record(r.Context(), audit.CalendarFeedRevoked(uid))
	w.WriteHeader(http.StatusNoContent)
}

// handleTaskFeed serves GET /feeds/{secret}/tasks.ics: the secret is the only
// credential (design D7). Unknown secrets count per address like failed CalDAV
// sign-ins; a valid feed is limited per token.
func (s *Server) handleTaskFeed(w http.ResponseWriter, r *http.Request) {
	ip := prefixKey(clientIP(r), 64)
	if s.davLimiter.blocked("feed:" + ip) {
		w.Header().Set("Retry-After", "60")
		writeError(w, http.StatusTooManyRequests, "rate_limited", "too many attempts; try again later")
		return
	}
	notFound := func() {
		s.davLimiter.allow("feed:" + ip)
		writeError(w, http.StatusNotFound, "not_found", "no such feed")
	}
	if !s.calFeedsOn.On(r.Context()) {
		notFound()
		return
	}
	secret := r.PathValue("secret")
	uid, ok := s.calWorker.Store.FeedUser(r.Context(), secret)
	if !ok {
		notFound()
		return
	}
	sum := sha256.Sum256([]byte(secret))
	if !s.feedLimiter.allow(hex.EncodeToString(sum[:8])) {
		w.Header().Set("Retry-After", "3600")
		writeError(w, http.StatusTooManyRequests, "rate_limited", "this feed was fetched too often; try again later")
		return
	}
	ctx := r.Context()
	cursor, err := s.sync.Cursor(ctx, uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	habits, err := s.calWorker.Store.FeedIncludesHabits(ctx, uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	gen, _ := s.sync.Generation(ctx)
	now := s.now()
	etag := fmt.Sprintf(`W/"%s-%d-%s"`, gen, cursor, now.UTC().Format("20060102"))
	if !habits {
		etag = strings.TrimSuffix(etag, `"`) + `-nohabits"`
	}
	w.Header().Set("ETag", etag)
	w.Header().Set("Cache-Control", "private, max-age="+strconv.Itoa(feedCacheSeconds))
	if match := r.Header.Get("If-None-Match"); match != "" && strings.Contains(match, etag) {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	tasks, err := s.feedTasks(r, uid)
	if err != nil {
		s.internal(w, err)
		return
	}
	if !habits {
		tasks = slices.DeleteFunc(tasks, func(t calfeed.FeedTask) bool { return t.Habit })
	}
	base := ""
	if s.cfg.BaseURL != nil {
		base = strings.TrimRight(s.cfg.BaseURL.String(), "/")
	}
	body := calfeed.WriteFeed(tasks, calfeed.FeedOptions{Now: now, BaseURL: base, Encrypted: s.encryptionStatus(ctx, uid).Enabled})
	w.Header().Set("Content-Type", "text/calendar; charset=utf-8")
	_, _ = w.Write(body)
}

// feedTasks lists the user's visible open tasks with a due date, like the CalDAV view.
func (s *Server) feedTasks(r *http.Request, uid string) ([]calfeed.FeedTask, error) {
	return s.dav.FeedTasks(r, uid)
}

// freeTimeEvents is find_free_time's view of the calendar (assistant-time-blocks
// D1): the events the calendar view would show for the days, times only, with
// the same switches as the events route.
func (s *Server) freeTimeEvents(ctx context.Context, uid, from, to string) ([]freetime.Event, error) {
	if s.calWorker == nil {
		return nil, nil
	}
	feeds, managed := s.calFeedsOn.On(ctx), s.calsyncOn.On(ctx)
	if !feeds && !managed {
		return nil, nil
	}
	rows, err := s.calWorker.Store.EventsOf(ctx, calfeed.Reader{UserID: uid, Workspaces: opsync.ReachWorkspaces(ctx)}, from, to, feeds, managed)
	if err != nil {
		return nil, err
	}
	when := func(w calfeed.When) freetime.When {
		out := freetime.When{Date: w.Date}
		if w.Time != nil {
			out.Time = *w.Time
		}
		if w.TZ != nil {
			out.TZ = *w.TZ
		}
		return out
	}
	out := make([]freetime.Event, 0, len(rows))
	for _, e := range rows {
		out = append(out, freetime.Event{Start: when(e.Start), End: when(e.End), AllDay: e.AllDay, Free: e.Free})
	}
	return out, nil
}
