package httpapi

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	loc "github.com/OpenTodoApp/opentodo/internal/location"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Saved locations, read only, so `ot` can set a task's location by name
// (agent-planning-fields D6); they are written through sync like the app does.
// Home Assistant's zones are the one exception (home-assistant-zones D1): the
// integration sends its whole zone list and the server writes the difference
// as ordinary place ops.
func (s *Server) registerPlaceRoutes(mux *routes) {
	mux.handle("GET /api/v1/places", signedIn, s.handleListPlaces)
	mux.handle("PUT /api/v1/places/home-assistant", signedIn, s.syncHomeAssistantZones)
}

func (s *Server) handleListPlaces(w http.ResponseWriter, r *http.Request) {
	list, err := s.sync.List(r.Context(), userFrom(r.Context()).ID, "place", false)
	if err != nil {
		s.internal(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"places": list})
}

// PlaceManagerHomeAssistant marks a place that follows a Home Assistant zone
// (place.managed_by, home-assistant-zones D2).
const PlaceManagerHomeAssistant = "homeassistant"

// maxZones bounds one zone list: 100 zones make at most 600 ops, one batch.
const (
	maxZones     = 100
	maxZoneIDLen = 255
)

type haZone struct {
	ID   string   `json:"id"`
	Name string   `json:"name"`
	Lat  *float64 `json:"lat"`
	Lon  *float64 `json:"lon"`
}

// zonePlaceID is the place a zone becomes: one id per account and zone, so a
// repeated or concurrent list writes the same place (home-assistant-zones D3).
func zonePlaceID(uid, zoneID string) string {
	return ids.NameID("place:"+PlaceManagerHomeAssistant+":"+uid, zoneID)
}

// syncHomeAssistantZones makes the account's Home Assistant places match the
// list: a new zone is created, a renamed or moved one changes only those
// fields, a missing one is deleted (tasks keep their own copy of the location),
// and one that comes back is restored. All in one strict batch; an unchanged
// list writes nothing.
func (s *Server) syncHomeAssistantZones(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	uid := userFrom(ctx).ID
	var in struct {
		Zones []haZone `json:"zones"`
	}
	if err := readJSON(r, &in); err != nil {
		badBodyWith(w, err, "invalid_input", `body must be {"zones": [{"id", "name", "lat", "lon"}]}`)
		return
	}
	if in.Zones == nil {
		writeError(w, http.StatusBadRequest, "invalid_input", "zones: required, a list (empty removes every zone)")
		return
	}
	if len(in.Zones) > maxZones {
		writeError(w, http.StatusBadRequest, "invalid_input", fmt.Sprintf("zones: at most %d", maxZones))
		return
	}
	seen := map[string]bool{}
	for i := range in.Zones {
		z := &in.Zones[i]
		z.Name = strings.TrimSpace(z.Name)
		switch {
		case z.ID == "" || len(z.ID) > maxZoneIDLen:
			writeError(w, http.StatusBadRequest, "invalid_input", fmt.Sprintf("zones[%d].id: required, at most %d characters", i, maxZoneIDLen))
			return
		case seen[z.ID]:
			writeError(w, http.StatusBadRequest, "invalid_input", fmt.Sprintf("zones[%d].id: %q is listed twice", i, z.ID))
			return
		case z.Name == "" || utf8.RuneCountInString(z.Name) > loc.MaxName:
			writeError(w, http.StatusBadRequest, "invalid_input", fmt.Sprintf("zones[%d].name: required, at most %d characters", i, loc.MaxName))
			return
		case z.Lat == nil || z.Lon == nil || !loc.ValidLat(*z.Lat) || !loc.ValidLon(*z.Lon):
			writeError(w, http.StatusBadRequest, "invalid_input", fmt.Sprintf("zones[%d]: lat from -90 to 90 and lon from -180 to 180 are required", i))
			return
		}
		seen[z.ID] = true
	}
	// Places are content: the server cannot write them for an encrypted account.
	if s.refuseIfEncrypted(w, r, "Home Assistant zones cannot be kept as saved locations with end-to-end encryption") {
		return
	}
	places, err := s.sync.List(ctx, uid, "place", true)
	if err != nil {
		s.internal(w, err)
		return
	}
	ops, counts := planZones(uid, in.Zones, places, s.now().UnixMilli(), s.opTS())
	if len(ops) > 0 {
		if _, ok := s.applyREST(w, ctx, uid, ops, "saved locations cannot be changed here", nil); !ok {
			return
		}
	}
	writeJSON(w, http.StatusOK, counts)
}

type zoneCounts struct {
	Created int `json:"created"`
	Updated int `json:"updated"`
	Removed int `json:"removed"`
}

// planZones is the ops that make the account's Home Assistant places match zones.
func planZones(uid string, zones []haZone, places []opsync.Entity, now, ts int64) ([]opsync.Op, zoneCounts) {
	byID := map[string]opsync.Entity{}
	var last float64
	for _, p := range places {
		id := p.String("id")
		byID[id] = p
		if !p.Deleted() && p.Number("position") > last {
			last = p.Number("position")
		}
	}
	var ops []opsync.Op
	var c zoneCounts
	write := func(id string, fields map[string]any) {
		body := make(map[string]json.RawMessage, len(fields))
		for k, v := range fields {
			body[k] = mustJSON(v)
		}
		ops = append(ops, fieldOps("place", id, body, ts)...)
	}
	keep := map[string]bool{}
	next := max(last, float64(now))
	for _, z := range zones {
		id := zonePlaceID(uid, z.ID)
		keep[id] = true
		geo := loc.Geo{Lat: loc.Round6(*z.Lat), Lon: loc.Round6(*z.Lon)}
		p, ok := byID[id]
		if !ok {
			next++
			write(id, map[string]any{"name": z.Name, "geo": geo, "position": next, "created_at": now, "managed_by": PlaceManagerHomeAssistant})
			c.Created++
			continue
		}
		fields := map[string]any{}
		if p.String("name") != z.Name {
			fields["name"] = z.Name
		}
		var old loc.Geo
		if json.Unmarshal(p["geo"], &old) != nil || string(p["geo"]) == "null" || old != geo {
			fields["geo"] = geo
		}
		if p.String("managed_by") != PlaceManagerHomeAssistant {
			fields["managed_by"] = PlaceManagerHomeAssistant
		}
		if p.Deleted() {
			next++
			fields["deleted_at"], fields["position"] = nil, next
		}
		if len(fields) > 0 {
			write(id, fields)
			c.Updated++
		}
	}
	for _, p := range places {
		id := p.String("id")
		if !keep[id] && !p.Deleted() && p.String("managed_by") == PlaceManagerHomeAssistant {
			write(id, map[string]any{"deleted_at": now})
			c.Removed++
		}
	}
	return ops, c
}
