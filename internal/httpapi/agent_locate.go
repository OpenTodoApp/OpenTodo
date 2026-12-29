package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"sync"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/agenttools"
	"github.com/OpenTodoApp/opentodo/internal/maps"
)

// agentGeocoder finds the point of an address an assistant wrote (OpenSpec
// change agent-locations) through the server's own address search: the same
// provider, switch and per-account limit as the location editor's search. An
// answer is kept in memory for a few minutes, never on disk, so a retried or
// replayed write plans the same location without a second search.
type agentGeocoder struct {
	maps  *maps.Service
	allow func(userID string) bool
	log   *slog.Logger
	now   func() time.Time

	mu    sync.Mutex
	cache map[agentLocateKey]agentLocateEntry
}

type agentLocateKey struct {
	user, address string
	near          agenttools.GeoPoint
}

type agentLocateEntry struct {
	at    time.Time
	point agenttools.GeoPoint
	ok    bool
}

const (
	agentLocateTTL       = 10 * time.Minute
	agentLocateFailedTTL = time.Minute
	agentLocateMaxCache  = 512
)

func (g *agentGeocoder) Locate(ctx context.Context, userID, address string, near *agenttools.GeoPoint) (agenttools.GeoPoint, bool) {
	key := agentLocateKey{user: userID, address: address}
	var n *maps.Near
	if near != nil {
		key.near = agenttools.GeoPoint{Lat: near.Lat, Lon: near.Lon}
		n = &maps.Near{Lat: near.Lat, Lon: near.Lon}
	}
	now := g.now()
	g.mu.Lock()
	if e, ok := g.cache[key]; ok && now.Sub(e.at) < agentLocateTTL {
		g.mu.Unlock()
		return e.point, e.ok
	}
	g.mu.Unlock()
	// Maps off for the server: no search, and none counted against the
	// person's own search limit.
	if e, err := g.maps.Effective(ctx); err != nil || !e.Enabled {
		return agenttools.GeoPoint{}, false
	}
	if g.allow != nil && !g.allow(userID) {
		return agenttools.GeoPoint{}, false
	}
	res, err := g.maps.Search(ctx, address, "", 1, n)
	e := agentLocateEntry{at: now}
	if err != nil {
		if !errors.Is(err, maps.ErrDisabled) && !errors.Is(err, maps.ErrInvalid) {
			// Never the address: it is the person's own text.
			g.log.Warn("assistant address search failed", "err", err)
		}
		// A failure is remembered for a minute, so a retry does not search again at once.
		e.at = now.Add(agentLocateFailedTTL - agentLocateTTL)
		res = nil
	}
	if len(res) > 0 {
		e.point = agenttools.GeoPoint{Name: res[0].Name, Address: res[0].Address, Lat: res[0].Lat, Lon: res[0].Lon}
		e.ok = true
	}
	g.mu.Lock()
	if g.cache == nil || len(g.cache) >= agentLocateMaxCache {
		g.cache = map[agentLocateKey]agentLocateEntry{}
	}
	g.cache[key] = e
	g.mu.Unlock()
	return e.point, e.ok
}
