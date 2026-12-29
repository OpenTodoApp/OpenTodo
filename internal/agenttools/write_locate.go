package agenttools

import (
	"context"
	"encoding/json"
	"math"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/ids"
	"github.com/OpenTodoApp/opentodo/internal/location"
	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// Locations an assistant writes (OpenSpec change agent-locations): a location
// given by name or address alone first becomes one of the user's saved
// locations when its name or address is theirs, and otherwise, when it has an
// address, gets the point the server's own address search finds for it, so the
// task shows on the map like one set in the app.

// Geocoder finds the point of an address an assistant wrote. It answers false
// when maps are off for the server, the account's search limit is spent, or
// the search finds nothing or fails; it never stops a write.
type Geocoder interface {
	Locate(ctx context.Context, userID, address string, near *GeoPoint) (GeoPoint, bool)
}

// GeoPoint is an address search result.
type GeoPoint struct {
	Name    string
	Address string
	Lat     float64
	Lon     float64
}

// SetGeocoder wires the address search (nil: addresses are kept as written).
func (r *Registry) SetGeocoder(g Geocoder) { r.geocoder = g }

const (
	// maxLocatePerCall bounds the searches one write call sends.
	maxLocatePerCall = 5
	// locateBudget bounds the time one write call spends searching: a slow
	// search leaves the location as written.
	locateBudget = 6 * time.Second
)

type noLookupsKey struct{}

// WithoutLookups marks a planning that must not search addresses: the agent
// REST routes' replay check plans a keyed create again only to compare it with
// what was stored (SameWrittenLocation).
func WithoutLookups(ctx context.Context) context.Context {
	return context.WithValue(ctx, noLookupsKey{}, true)
}

func lookupsOff(ctx context.Context) bool { v, _ := ctx.Value(noLookupsKey{}).(bool); return v }

// savedPlaceFor names the saved location the written location is, "" when
// none or more than one is: by address when one is written, by name only
// when none is, so a written address is never replaced by another one.
func (snap *snapshot) savedPlaceFor(name, address string) string {
	name, address = foldText(name), foldText(address)
	match := ""
	for id, pl := range snap.places {
		if pl.Number("deleted_at") != 0 {
			continue
		}
		var same bool
		if address != "" {
			same = address == foldText(plainOrEmpty(pl, "address"))
		} else {
			same = name != "" && name == foldText(plainOrEmpty(pl, "name"))
		}
		if same {
			if match != "" {
				return ""
			}
			match = id
		}
	}
	return match
}

func foldText(s string) string { return strings.ToLower(strings.Join(strings.Fields(s), " ")) }

// pendingLocation is a planned location to search once the whole call is valid.
type pendingLocation struct {
	item  int
	patch map[string]json.RawMessage
}

// wantsLookup reports a planned location with an address and no point.
func wantsLookup(patch map[string]json.RawMessage) bool {
	v, ok := patch["location"]
	if !ok {
		return false
	}
	var l location.Location
	return json.Unmarshal(v, &l) == nil && l.Lat == nil && l.PlaceID == "" && strings.TrimSpace(l.Address) != ""
}

// locateAll gives each pending location the point the address search finds,
// after the call was checked, so a refused call sends nothing. It returns what
// to tell the assistant: per searched item the point found or that it was kept
// as written.
func (r *Registry) locateAll(ctx context.Context, c Caller, snap *snapshot, pending []pendingLocation) []map[string]any {
	if len(pending) == 0 || r.geocoder == nil || c.Encrypted || lookupsOff(ctx) {
		return nil
	}
	if prefs, err := r.get(ctx, c.UserID, "user_prefs", "me"); err != nil || (prefs != nil && prefs.String("maps") == "off") {
		// The person turned maps off: nothing is sent to the map provider.
		return nil
	}
	ctx, cancel := context.WithTimeout(ctx, locateBudget)
	defer cancel()
	near := snap.nearPlace()
	var out []map[string]any
	for n, p := range pending {
		found := map[string]any{"item": p.item, "found": false}
		out = append(out, found)
		if n >= maxLocatePerCall || ctx.Err() != nil {
			continue
		}
		var l location.Location
		if json.Unmarshal(p.patch["location"], &l) != nil {
			continue
		}
		g, ok := r.geocoder.Locate(ctx, c.UserID, l.Address, near)
		if !ok || !sameNumbers(l.Address, g.Address) {
			continue
		}
		lat, lon := location.Round6(g.Lat), location.Round6(g.Lon)
		l.Lat, l.Lon = &lat, &lon
		if strings.TrimSpace(l.Name) == "" {
			l.Name = g.Name
		}
		if l.Validate() != nil {
			continue
		}
		p.patch["location"] = raw(l)
		found["found"], found["address"], found["lat"], found["lon"] = true, g.Address, lat, lon
	}
	return out
}

// SameWrittenLocation reports whether a stored location is what planning the
// written one again without lookups gives, or that plus a point found for its
// address and the saved location it was linked to. The replay check of a keyed create compares with it, so a retry
// matches whatever the search answered the first time.
func SameWrittenLocation(planned, stored json.RawMessage) bool {
	if opsync.SameJSON(planned, stored) {
		return true
	}
	var p, s location.Location
	if json.Unmarshal(planned, &p) != nil || json.Unmarshal(stored, &s) != nil {
		return false
	}
	switch {
	case p.Address != s.Address, p.PlaceID != "" && p.PlaceID != s.PlaceID:
		return false
	case p.Lat != nil && (s.Lat == nil || *p.Lat != *s.Lat || *p.Lon != *s.Lon):
		return false
	}
	return p.Name == s.Name || p.Name == ""
}

// nearPlace is where searches rank first, as in the app's location editor:
// the user's first saved location with a point.
func (snap *snapshot) nearPlace() *GeoPoint {
	ids := make([]string, 0, len(snap.places))
	for id, pl := range snap.places {
		if pl.Number("deleted_at") == 0 {
			ids = append(ids, id)
		}
	}
	slices.SortFunc(ids, func(a, b string) int {
		return cmpPlace(snap.places[a], snap.places[b], a, b)
	})
	for _, id := range ids {
		if g, err := location.DecodeGeo(snap.places[id]["geo"]); err == nil {
			return &GeoPoint{Lat: g.Lat, Lon: g.Lon}
		}
	}
	return nil
}

func cmpPlace(a, b opsync.Entity, ida, idb string) int {
	if pa, pb := a.Number("position"), b.Number("position"); pa != pb {
		if pa < pb {
			return -1
		}
		return 1
	}
	return strings.Compare(ida, idb)
}

var number = regexp.MustCompile(`\d+`)

// sameNumbers keeps a search from moving a task to another town: every long
// number written (a postcode, a house number like 1600) must be a number of
// the address found.
func sameNumbers(written, found string) bool {
	have := map[string]bool{}
	for _, n := range number.FindAllString(found, -1) {
		have[n] = true
	}
	for _, n := range number.FindAllString(written, -1) {
		if len(n) >= 4 && !have[n] {
			return false
		}
	}
	return true
}

// locatedPlan searches the planned task locations that have an address and
// no point, once the whole call was checked, and tells the assistant which
// got a point on the map (by item, in the order of out), so it can say where
// it put the task or correct it with lat and lon.
func (r *Registry) locatedPlan(ctx context.Context, c Caller, snap *snapshot, cs ChangeSet, out []map[string]any, res map[string]any) Plan {
	item := map[string]int{}
	for i, o := range out {
		if id, ok := o["id"].(string); ok {
			item[id] = i
		}
	}
	var pending []pendingLocation
	for _, ch := range cs {
		if i, ok := item[ch.EntityID]; ok && ch.Entity == "task" && wantsLookup(ch.Patch) {
			pending = append(pending, pendingLocation{i, ch.Patch})
		}
	}
	if located := r.locateAll(ctx, c, snap, pending); len(located) > 0 {
		res["locations"] = located
	}
	// Count stays the tasks': a saved location comes with its task.
	n := len(cs)
	return Plan{Result: res, Changes: snap.savePlaces(ctx, c, cs), Count: n}
}

// samePlaceMeters is how close two points are to be one place written two ways
// ("Henschelstr. 17" and "Henschelstraße 17").
const samePlaceMeters = 50

// placeText is a place as the planning compares it.
type placeText struct {
	id, name, address string
	geo               *location.Geo
}

// savePlaces makes every task location the call writes one of the user's
// saved locations, as the app's "Save for reuse" does (agent-locations D6): a
// saved location with the same address, or a point within 50 m, is linked;
// otherwise one is created and linked, once per place in the call. A location
// without a name or an address, an encrypted account and a token limited to
// workspaces (places belong to no workspace) keep the location as written.
func (snap *snapshot) savePlaces(ctx context.Context, c Caller, cs ChangeSet) ChangeSet {
	if c.Encrypted || c.Scope == ScopeRoutine || opsync.Reached(ctx) || lookupsOff(ctx) {
		return cs
	}
	var known []placeText
	for id, pl := range snap.places {
		if pl.Number("deleted_at") != 0 {
			continue
		}
		p := placeText{id: id, name: plainOrEmpty(pl, "name"), address: plainOrEmpty(pl, "address")}
		if g, err := location.DecodeGeo(pl["geo"]); err == nil {
			p.geo = &g
		}
		known = append(known, p)
	}
	slices.SortFunc(known, func(a, b placeText) int { return strings.Compare(a.id, b.id) })
	now := stamp()
	for k, n := 0, len(cs); k < n; k++ {
		ch := cs[k]
		var l location.Location
		if ch.Entity != "task" || json.Unmarshal(ch.Patch["location"], &l) != nil || l.PlaceID != "" {
			continue
		}
		name := strings.TrimSpace(l.Name)
		if name == "" {
			name, _, _ = strings.Cut(l.Address, ",")
			name = strings.TrimSpace(name)
		}
		if name == "" {
			continue
		}
		var geo *location.Geo
		if l.Lat != nil {
			geo = &location.Geo{Lat: *l.Lat, Lon: *l.Lon}
		}
		id := matchPlace(known, name, l.Address, geo)
		if id == "" {
			id = ids.New()
			if ch.opSeed != "" {
				id = ids.NameID("agent-place", ch.opSeed+":"+ch.EntityID)
			}
			patch := map[string]json.RawMessage{"name": raw(textutil.TruncateRunes(name, location.MaxName, "")), "address": raw(l.Address),
				"geo": raw(geo), "position": raw(now + int64(k)), "created_at": raw(now), "deleted_at": nullRaw}
			if checkPatch("", "place", id, patch) != nil {
				continue
			}
			cs = append(cs, Change{Entity: "place", EntityID: id, Create: true, Patch: patch, opSeed: ch.opSeed})
			known = append(known, placeText{id: id, name: name, address: l.Address, geo: geo})
		}
		l.PlaceID = id
		ch.Patch["location"] = raw(l)
	}
	return cs
}

// matchPlace names the known place this one is: the same address; or, when
// no address is written, the same name; or the nearest point within
// samePlaceMeters that has the same name or the same house numbers, so a
// neighbour is never taken for it. "" when none.
func matchPlace(known []placeText, name, address string, geo *location.Geo) string {
	best, bestM := "", float64(samePlaceMeters)
	for _, p := range known {
		switch {
		case address != "" && foldText(address) == foldText(p.address):
			return p.id
		case address == "" && foldText(name) == foldText(p.name):
			return p.id
		case geo != nil && p.geo != nil && (foldText(name) == foldText(p.name) || sameHouse(address, p.address)):
			if m := metersApart(*geo, *p.geo); m <= bestM {
				best, bestM = p.id, m
			}
		}
	}
	return best
}

// sameHouse reports two addresses with the same numbers (house number,
// postcode), at least one of them.
func sameHouse(a, b string) bool {
	na, nb := number.FindAllString(a, -1), number.FindAllString(b, -1)
	slices.Sort(na)
	slices.Sort(nb)
	return len(na) > 0 && slices.Equal(na, nb)
}

// metersApart is the distance between two close points (equirectangular).
func metersApart(a, b location.Geo) float64 {
	const r = 6371000.0
	x := (b.Lon - a.Lon) * math.Pi / 180 * math.Cos((a.Lat+b.Lat)/2*math.Pi/180)
	y := (b.Lat - a.Lat) * math.Pi / 180
	return r * math.Hypot(x, y)
}
