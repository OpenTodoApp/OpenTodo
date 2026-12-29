package agenttools

import (
	"context"
	"encoding/json"
	"testing"
)

// fakeGeocoder answers every search with one point unless ok is false.
type fakeGeocoder struct {
	point GeoPoint
	ok    bool
	asked []string
}

func (g *fakeGeocoder) Locate(_ context.Context, _, address string, _ *GeoPoint) (GeoPoint, bool) {
	g.asked = append(g.asked, address)
	return g.point, g.ok
}

func taskLocation(t *testing.T, f *fixture, id string) map[string]any {
	t.Helper()
	var l map[string]any
	if err := json.Unmarshal(f.get("u1", id)["location"], &l); err != nil {
		t.Fatalf("location of %s: %v", id, err)
	}
	return l
}

func createWithLocation(f *fixture, c Caller, loc map[string]any) (string, map[string]any) {
	f.t.Helper()
	out := f.mustCall(c, "create_tasks", map[string]any{"items": []any{map[string]any{"title": "Party", "location": loc}}})
	return out["ids"].([]string)[0], out
}

func TestAssistantAddressGetsPoint(t *testing.T) {
	f := newFixture(t)
	g := &fakeGeocoder{ok: true, point: GeoPoint{Name: "Example Hall", Address: "Musterstraße 5, 80331 München, Deutschland", Lat: 48.1371234567, Lon: 11.5754321}}
	f.reg.SetGeocoder(g)
	id, out := createWithLocation(f, agent("u1"), map[string]any{"name": "Example Hall", "address": "Musterstr. 5, 80331 München"})
	l := taskLocation(t, f, id)
	if l["lat"] != 48.137123 || l["lon"] != 11.575432 || l["name"] != "Example Hall" || l["address"] != "Musterstr. 5, 80331 München" {
		t.Fatalf("location = %v", l)
	}
	locs, _ := out["locations"].([]map[string]any)
	if len(locs) != 1 || locs[0]["found"] != true || locs[0]["item"] != 0 {
		t.Fatalf("result locations = %v", out["locations"])
	}
}

func TestAssistantAddressKeptAsWritten(t *testing.T) {
	cases := map[string]*fakeGeocoder{
		"nothing found": {ok: false},
		// The search found the street in another town: the postcode differs.
		"other town": {ok: true, point: GeoPoint{Address: "Musterstraße 5, 10115 Berlin", Lat: 52.5, Lon: 13.4}},
	}
	for name, g := range cases {
		t.Run(name, func(t *testing.T) {
			f := newFixture(t)
			f.reg.SetGeocoder(g)
			id, out := createWithLocation(f, agent("u1"), map[string]any{"address": "Musterstr. 5, 80331 München"})
			l := taskLocation(t, f, id)
			if _, has := l["lat"]; has || l["address"] != "Musterstr. 5, 80331 München" {
				t.Fatalf("location = %v", l)
			}
			locs, _ := out["locations"].([]map[string]any)
			if len(locs) != 1 || locs[0]["found"] != false {
				t.Fatalf("result locations = %v", out["locations"])
			}
		})
	}
}

func TestAssistantLocationNoSearch(t *testing.T) {
	f := newFixture(t)
	g := &fakeGeocoder{ok: true, point: GeoPoint{Address: "x", Lat: 1, Lon: 1}}
	f.reg.SetGeocoder(g)
	c := agent("u1")
	// A name alone is never searched: it could be anywhere.
	createWithLocation(f, c, map[string]any{"name": "Grandma's"})
	// Coordinates given are kept.
	createWithLocation(f, c, map[string]any{"address": "Via Roma 1, 10121 Torino", "lat": 45.0, "lon": 7.6})
	// The person turned maps off.
	f.put("u1", "user_prefs", "me", map[string]any{"maps": "off"})
	id, _ := createWithLocation(f, c, map[string]any{"address": "Via Roma 1, 10121 Torino"})
	if len(g.asked) != 0 {
		t.Fatalf("searched %v", g.asked)
	}
	if l := taskLocation(t, f, id); l["address"] != "Via Roma 1, 10121 Torino" {
		t.Fatalf("location = %v", l)
	}
}

func TestAssistantLocationSavedPlace(t *testing.T) {
	f := newFixture(t)
	g := &fakeGeocoder{ok: true, point: GeoPoint{Address: "x", Lat: 1, Lon: 1}}
	f.reg.SetGeocoder(g)
	f.put("u1", "place", "gym", map[string]any{"name": "Gym", "address": "Via Roma 1, 10121 Torino", "geo": map[string]any{"lat": 45.07, "lon": 7.68}})
	id, _ := createWithLocation(f, agent("u1"), map[string]any{"name": "  gym "})
	l := taskLocation(t, f, id)
	if l["place_id"] != "gym" || l["lat"] != 45.07 || l["address"] != "Via Roma 1, 10121 Torino" {
		t.Fatalf("location = %v", l)
	}
	if len(g.asked) != 0 {
		t.Fatalf("searched %v", g.asked)
	}
}

func TestAssistantLocationUpdateAndLimit(t *testing.T) {
	f := newFixture(t)
	g := &fakeGeocoder{ok: true, point: GeoPoint{Address: "Via Roma 1, 10121 Torino, Italia", Lat: 45.07, Lon: 7.68}}
	f.reg.SetGeocoder(g)
	var items []any
	for range maxLocatePerCall + 2 {
		items = append(items, map[string]any{"title": "Errand", "location": map[string]any{"address": "Via Roma 1, 10121 Torino"}})
	}
	out := f.mustCall(agent("u1"), "create_tasks", map[string]any{"items": items})
	if len(g.asked) != maxLocatePerCall {
		t.Fatalf("searches = %d, want %d", len(g.asked), maxLocatePerCall)
	}
	if locs, _ := out["locations"].([]map[string]any); len(locs) != maxLocatePerCall+2 || locs[len(locs)-1]["found"] != false {
		t.Fatalf("result locations = %v", out["locations"])
	}
	ids := out["ids"].([]string)
	if l := taskLocation(t, f, ids[len(ids)-1]); l["lat"] != nil {
		t.Fatalf("over the limit, location = %v", l)
	}
	up := f.mustCall(agent("u1"), "update_tasks", map[string]any{"updates": []any{map[string]any{"id": ids[len(ids)-1], "location": map[string]any{"address": "Via Roma 1, 10121 Torino"}}}})
	if l := taskLocation(t, f, ids[len(ids)-1]); l["lat"] != 45.07 {
		t.Fatalf("after update, location = %v (%v)", l, up["locations"])
	}
}

func TestSameNumbers(t *testing.T) {
	for _, c := range []struct {
		written, found string
		want           bool
	}{
		{"Musterstr. 5, 80331 München", "Musterstraße 5, 80331 München", true},
		{"Musterstr. 5, 80331 München", "Musterstraße 5, 10115 Berlin", false},
		{"1600 Amphitheatre Pkwy", "1600 Amphitheatre Parkway, 94043 Mountain View", true},
		{"Via Roma 1, Torino", "Via Roma 1, 10121 Torino", true},
		{"Main St 1, 1000 Town", "Main St 1, 10001 City", false},
	} {
		if got := sameNumbers(c.written, c.found); got != c.want {
			t.Errorf("sameNumbers(%q, %q) = %v", c.written, c.found, got)
		}
	}
}

func TestAssistantLocationNameWithOtherAddress(t *testing.T) {
	f := newFixture(t)
	g := &fakeGeocoder{ok: true, point: GeoPoint{Address: "Via Po 3, 10124 Torino, Italia", Lat: 45.06, Lon: 7.69}}
	f.reg.SetGeocoder(g)
	f.put("u1", "place", "gym", map[string]any{"name": "Gym", "address": "Via Roma 1, 10121 Torino", "geo": map[string]any{"lat": 45.07, "lon": 7.68}})
	// The written address wins over a saved location of the same name.
	id, _ := createWithLocation(f, agent("u1"), map[string]any{"name": "Gym", "address": "Via Po 3, 10124 Torino"})
	if l := taskLocation(t, f, id); l["place_id"] == "gym" || l["address"] != "Via Po 3, 10124 Torino" || l["lat"] != 45.06 {
		t.Fatalf("location = %v", l)
	}
}

func TestAssistantLocationRefusedCallSearchesNothing(t *testing.T) {
	f := newFixture(t)
	g := &fakeGeocoder{ok: true, point: GeoPoint{Address: "x", Lat: 1, Lon: 1}}
	f.reg.SetGeocoder(g)
	_, err := f.call(agent("u1"), "create_tasks", map[string]any{"items": []any{
		map[string]any{"title": "Party", "location": map[string]any{"address": "Via Roma 1, 10121 Torino"}},
		map[string]any{"title": "Other", "blocked_by": []string{"nowhere"}},
	}})
	if err == nil || len(g.asked) != 0 {
		t.Fatalf("err = %v, searched %v", err, g.asked)
	}
}

func TestAssistantLocationWithoutLookups(t *testing.T) {
	f := newFixture(t)
	g := &fakeGeocoder{ok: true, point: GeoPoint{Address: "Via Roma 1, 10121 Torino", Lat: 45.07, Lon: 7.68}}
	f.reg.SetGeocoder(g)
	raw, _ := json.Marshal(map[string]any{"items": []any{map[string]any{"title": "Party", "location": map[string]any{"address": "Via Roma 1, 10121 Torino"}}}})
	if _, err := f.reg.PlanAll(WithoutLookups(context.Background()), agent("u1"), []ToolCall{{Name: "create_tasks", Args: raw}}); err != nil {
		t.Fatal(err)
	}
	if len(g.asked) != 0 {
		t.Fatalf("searched %v", g.asked)
	}
}

func TestSameWrittenLocation(t *testing.T) {
	j := func(v map[string]any) json.RawMessage { b, _ := json.Marshal(v); return b }
	written := j(map[string]any{"name": "Hall", "address": "Musterstr. 5, 80331 München"})
	for _, c := range []struct {
		stored json.RawMessage
		want   bool
	}{
		{written, true},
		{j(map[string]any{"name": "Hall", "address": "Musterstr. 5, 80331 München", "lat": 48.1, "lon": 11.5}), true},
		{j(map[string]any{"name": "Other", "address": "Musterstr. 5, 80331 München", "lat": 48.1, "lon": 11.5}), false},
		{j(map[string]any{"name": "Hall", "address": "Elsewhere 1", "lat": 48.1, "lon": 11.5}), false},
		{j(map[string]any{"name": "Hall", "address": "Musterstr. 5, 80331 München"}), true},
	} {
		if got := SameWrittenLocation(written, c.stored); got != c.want {
			t.Errorf("SameWrittenLocation(%s) = %v", c.stored, got)
		}
	}
}

func places(t *testing.T, f *fixture) map[string]map[string]any {
	t.Helper()
	rows, err := f.sync.List(context.Background(), "u1", "place", false)
	if err != nil {
		t.Fatal(err)
	}
	out := map[string]map[string]any{}
	for _, r := range rows {
		m := map[string]any{}
		for k, v := range r {
			var x any
			_ = json.Unmarshal(v, &x)
			m[k] = x
		}
		out[r.String("id")] = m
	}
	return out
}

func TestAssistantLocationBecomesSavedLocation(t *testing.T) {
	f := newFixture(t)
	g := &fakeGeocoder{ok: true, point: GeoPoint{Address: "Musterstraße 5, 80331 München", Lat: 48.137, Lon: 11.575}}
	f.reg.SetGeocoder(g)
	out := f.mustCall(agent("u1"), "create_tasks", map[string]any{"items": []any{
		map[string]any{"title": "Party", "location": map[string]any{"name": "Example Hall", "address": "Musterstr. 5, 80331 München"}},
		map[string]any{"title": "Gift", "location": map[string]any{"name": "Example Hall", "address": "Musterstr. 5, 80331 München"}},
	}})
	ids := out["ids"].([]string)
	ps := places(t, f)
	if len(ps) != 1 {
		t.Fatalf("places = %v", ps)
	}
	var pid string
	for id, p := range ps {
		pid = id
		if p["name"] != "Example Hall" || p["address"] != "Musterstr. 5, 80331 München" || p["geo"].(map[string]any)["lat"] != 48.137 {
			t.Fatalf("place = %v", p)
		}
	}
	for _, id := range ids {
		if l := taskLocation(t, f, id); l["place_id"] != pid || l["lat"] != 48.137 {
			t.Fatalf("task %s location = %v", id, l)
		}
	}
	// Written another way, at the same spot: the same saved location.
	g.point = GeoPoint{Address: "Musterstraße 5, 80331 München", Lat: 48.13702, Lon: 11.57501}
	id, _ := createWithLocation(f, agent("u1"), map[string]any{"name": "The hall", "address": "Musterstraße 5, 80331 München"})
	if l := taskLocation(t, f, id); l["place_id"] != pid || len(places(t, f)) != 1 {
		t.Fatalf("location = %v, places = %v", l, places(t, f))
	}
}

func TestAssistantLocationNotSaved(t *testing.T) {
	f := newFixture(t)
	// Coordinates alone have no name to save under.
	id, _ := createWithLocation(f, agent("u1"), map[string]any{"lat": 45.0, "lon": 7.6})
	if l := taskLocation(t, f, id); l["place_id"] != nil || len(places(t, f)) != 0 {
		t.Fatalf("location = %v", l)
	}
	// A name alone becomes a saved location without a point, as "Save for reuse" does.
	id, _ = createWithLocation(f, agent("u1"), map[string]any{"name": "Grandma's"})
	if l := taskLocation(t, f, id); l["place_id"] == nil || len(places(t, f)) != 1 {
		t.Fatalf("location = %v", l)
	}
}

func TestAssistantLocationNeighbourIsNotTheSamePlace(t *testing.T) {
	f := newFixture(t)
	f.put("u1", "place", "office", map[string]any{"name": "Office", "address": "Via Roma 1, 10121 Torino", "geo": map[string]any{"lat": 45.07, "lon": 7.68}})
	// 20 m away, another house number: a place of its own.
	id, _ := createWithLocation(f, agent("u1"), map[string]any{"name": "Pharmacy", "address": "Via Roma 3, 10121 Torino", "lat": 45.07018, "lon": 7.68})
	if l := taskLocation(t, f, id); l["place_id"] == "office" || l["place_id"] == nil || len(places(t, f)) != 2 {
		t.Fatalf("location = %v", l)
	}
}

func TestAssistantLocationPlacesAcrossCalls(t *testing.T) {
	f := newFixture(t)
	item := func(title string) json.RawMessage {
		b, _ := json.Marshal(map[string]any{"items": []any{map[string]any{"title": title, "location": map[string]any{"name": "Hall", "address": "Via Po 3, 10124 Torino"}}}})
		return b
	}
	if _, err := f.reg.CallAll(context.Background(), agent("u1"), []ToolCall{{Name: "create_tasks", Args: item("A")}, {Name: "create_tasks", Args: item("B")}}); err != nil {
		t.Fatal(err)
	}
	if ps := places(t, f); len(ps) != 1 {
		t.Fatalf("places = %v", ps)
	}
}

func TestAssistantLocationRoutineSavesNothing(t *testing.T) {
	f := newFixture(t)
	c := agent("u1")
	c.Scope = ScopeRoutine
	raw, _ := json.Marshal(map[string]any{"items": []any{map[string]any{"title": "Errand", "location": map[string]any{"name": "Hall", "address": "Via Po 3, 10124 Torino"}}}})
	plans, err := f.reg.PlanAll(context.Background(), c, []ToolCall{{Name: "create_tasks", Args: raw}})
	if err != nil {
		t.Fatal(err)
	}
	for _, ch := range plans[0].Changes {
		if ch.Entity == "place" {
			t.Fatal("a routine saved a location")
		}
	}
}

func TestAssistantLocationCountAndUndo(t *testing.T) {
	f := newFixture(t)
	out := f.mustCall(agent("u1"), "create_tasks", map[string]any{"items": []any{map[string]any{"title": "Party", "location": map[string]any{"name": "Hall", "address": "Via Po 3, 10124 Torino"}}}})
	if out["changed"] != 1 {
		t.Fatalf("changed = %v", out["changed"])
	}
	var pid string
	for id := range places(t, f) {
		pid = id
	}
	// The user links another task to the saved location: undoing the write keeps it.
	f.task("u1", "mine", "Mine", map[string]any{"location": map[string]any{"name": "Hall", "place_id": pid}})
	f.mustCall(agent("u1"), "undo_write", map[string]any{"write_id": out["write_id"], "confirm": true})
	if p := places(t, f)[pid]; p == nil || p["deleted_at"] != nil {
		t.Fatalf("place = %v", p)
	}
}
