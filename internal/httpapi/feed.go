package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"net/http"
	"strings"

	"github.com/OpenTodoApp/opentodo/internal/activity"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// handleFeed serves GET /api/v1/activity (OpenSpec change `activity-feed`,
// design D4): events across every shared project the caller is a member of,
// newest first, paged by the same (ts, id) cursor as the per-project route.
// Each project's ops are derived on their own, exactly as the project route
// does, so an event has the same id, fold and kind in both. Optional filters:
// project (an id; a project the caller is not a member of yields no events),
// actor (an account id) and kind (one or more feed categories, comma-separated,
// see activity.FeedKinds; workspace-activity D4).
// The cursor is read from `cursor`, or `before` like the other activity routes.
func (s *Server) handleFeed(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	q := r.URL.Query()
	limit, ok := queryLimit(w, r, ActivityPageSize, ActivityMaxPageSize)
	if !ok {
		return
	}
	kinds, ok := feedKinds(w, q.Get("kind"))
	if !ok {
		return
	}
	project := q.Get("project")
	open := func(upTo int64) (*opsync.FeedReader, error) { return s.sync.FeedReader(ctx, uid, project, upTo) }
	f := feedFilter{Actor: q.Get("actor"), Kinds: kinds, From: math.MinInt64, To: math.MaxInt64}
	s.writeFeedPage(w, r, uid, open, f, limit)
}

// feedFilter is what a feed page keeps (opsync.FeedFilter).
type feedFilter = opsync.FeedFilter

// feedKinds parses a comma-separated list of feed categories (empty: all),
// answering 400 for an unknown one.
func feedKinds(w http.ResponseWriter, v string) (map[string]bool, bool) {
	out := map[string]bool{}
	for k := range strings.SplitSeq(v, ",") {
		if k = strings.TrimSpace(k); k == "" {
			continue
		}
		if !activity.KnownFeedKind(k) {
			writeError(w, http.StatusBadRequest, "invalid_input", "kind must be one or more of "+strings.Join(activity.FeedKinds, ", "))
			return nil, false
		}
		out[k] = true
	}
	return out, true
}

// writeFeedPage answers one page of a feed-shaped route, each event labelled
// with its project ("" and no name for the Inbox).
func (s *Server) writeFeedPage(w http.ResponseWriter, r *http.Request, uid string, open func(upTo int64) (*opsync.FeedReader, error), f feedFilter, limit int) {
	ctx := r.Context()
	cursor := r.URL.Query().Get("cursor")
	if cursor == "" {
		cursor = r.URL.Query().Get("before")
	}
	page, next, projectOf, err := feedPage(ctx, open, f, cursor, limit)
	if errors.Is(err, activity.ErrBadCursor) {
		writeError(w, http.StatusBadRequest, "invalid_input", "cursor must be a cursor returned by this route")
		return
	}
	if errors.Is(err, opsync.ErrNotFound) {
		// Only the workspace route's reader refuses: a workspace the caller
		// does not belong to, read before anything else.
		writeError(w, http.StatusNotFound, "not_found", "workspace not found")
		return
	}
	if err != nil {
		s.internal(w, err)
		return
	}
	out := s.labelEvents(ctx, uid, page)
	names := map[string]string{}
	for i := range out {
		pid := projectOf[out[i].ID]
		name, seen := names[pid]
		if !seen && pid != "" {
			if p, err := s.sync.Get(ctx, uid, "project", pid); err == nil && p != nil {
				_ = json.Unmarshal(p["name"], &name)
			}
			names[pid] = name
		}
		out[i].ProjectID, out[i].ProjectName = pid, name
	}
	resp := map[string]any{"events": out, "more": next != ""}
	if next != "" {
		resp["cursor"] = next
	}
	writeJSON(w, http.StatusOK, resp)
}

// feedPage computes one page of a feed (opsync.FeedPage).
func feedPage(ctx context.Context, open func(upTo int64) (*opsync.FeedReader, error), f feedFilter, cursor string, limit int) ([]activity.Event, string, map[string]string, error) {
	return opsync.FeedPage(ctx, open, f, cursor, limit)
}
