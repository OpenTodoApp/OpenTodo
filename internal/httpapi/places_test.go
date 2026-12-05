package httpapi

import (
	"context"
	"testing"

	opsync "github.com/OpenTodoApp/opentodo/internal/sync"
)

// Home Assistant zones as saved locations (OpenSpec change home-assistant-zones).

func zone(id, name string, lat, lon float64) map[string]any {
	return map[string]any{"id": id, "name": name, "lat": lat, "lon": lon}
}

func (e *env) putZones(zones ...map[string]any) map[string]any {
	e.t.Helper()
	if zones == nil {
		zones = []map[string]any{}
	}
	resp, out := e.do("PUT", "/api/v1/places/home-assistant", map[string]any{"zones": zones})
	e.mustStatus(resp, 200, out)
	return out
}

func (e *env) place(id string) opsync.Entity {
	e.t.Helper()
	p, err := e.sync.Get(context.Background(), e.userID(), "place", id)
	if err != nil || p == nil {
		e.t.Fatalf("place %s: %v %v", id, p, err)
	}
	return p
}

func counts(out map[string]any) [3]float64 {
	return [3]float64{out["created"].(float64), out["updated"].(float64), out["removed"].(float64)}
}

func TestHomeAssistantZonesFollowTheList(t *testing.T) {
	e := ownerEnv(t)
	uid := e.userID()
	// A place the user made is never touched.
	own := opsync.Op{ID: "own-1", Entity: "place", EntityID: "own", Field: "name", Value: mustJSON("Mum's"), TS: e.sync.ServerTS(), Device: serverDevice}
	if _, err := e.sync.ApplyStrict(context.Background(), uid, []opsync.Op{own}); err != nil {
		t.Fatal(err)
	}

	out := e.putZones(zone("zone.home", "Home", 45.4642, 9.19), zone("zone.gym", "Gym", 45.47, 9.2))
	if counts(out) != [3]float64{2, 0, 0} {
		t.Fatalf("first list = %v", out)
	}
	gym := zonePlaceID(uid, "zone.gym")
	if p := e.place(gym); p.String("name") != "Gym" || p.String("managed_by") != "homeassistant" || string(p["geo"]) != `{"lat":45.47,"lon":9.2}` || p.Deleted() {
		t.Fatalf("gym = %v", p)
	}
	task := e.newTask(map[string]any{"title": "Swim", "location": map[string]any{"name": "Gym", "lat": 45.47, "lon": 9.2, "place_id": gym}})

	// The same list again writes nothing.
	if out := e.putZones(zone("zone.home", "Home", 45.4642, 9.19), zone("zone.gym", "Gym", 45.47, 9.2)); counts(out) != [3]float64{0, 0, 0} {
		t.Fatalf("same list = %v", out)
	}

	// A rename changes the name only; the linked task follows without a write.
	if out := e.putZones(zone("zone.home", "Home", 45.4642, 9.19), zone("zone.gym", "Gym (new)", 45.47, 9.2)); counts(out) != [3]float64{0, 1, 0} {
		t.Fatalf("rename = %v", out)
	}
	if p := e.place(gym); p.String("name") != "Gym (new)" {
		t.Fatalf("renamed gym = %v", p)
	}

	// A zone that is gone is deleted; the task keeps its own copy.
	if out := e.putZones(zone("zone.home", "Home", 45.4642, 9.19)); counts(out) != [3]float64{0, 0, 1} {
		t.Fatalf("removal = %v", out)
	}
	if !e.place(gym).Deleted() {
		t.Fatal("the removed zone is still offered")
	}
	loc := e.task(task)["location"].(map[string]any)
	if loc["place_id"] != gym || loc["name"] != "Gym" || loc["lat"] != 45.47 {
		t.Fatalf("task location changed: %v", loc)
	}
	if p := e.place("own"); p.Deleted() || p.String("name") != "Mum's" {
		t.Fatalf("the user's own place changed: %v", p)
	}

	// It comes back under the same id, after the other places.
	home := e.place(zonePlaceID(uid, "zone.home"))
	if out := e.putZones(zone("zone.home", "Home", 45.4642, 9.19), zone("zone.gym", "Gym", 45.48, 9.2)); counts(out) != [3]float64{0, 1, 0} {
		t.Fatalf("return = %v", out)
	}
	p := e.place(gym)
	if p.Deleted() || string(p["geo"]) != `{"lat":45.48,"lon":9.2}` || p.Number("position") <= home.Number("position") {
		t.Fatalf("restored gym = %v (home %v)", p, home)
	}

	// An empty list removes every zone and nothing else.
	if out := e.putZones(); counts(out) != [3]float64{0, 0, 2} {
		t.Fatalf("empty list = %v", out)
	}
	if e.place("own").Deleted() {
		t.Fatal("an empty list deleted the user's own place")
	}
}

func TestHomeAssistantZonesRefused(t *testing.T) {
	e := ownerEnv(t)
	bad := []map[string]any{
		{},
		{"zones": []any{map[string]any{"name": "Home", "lat": 1, "lon": 1}}},
		{"zones": []any{map[string]any{"id": "zone.home", "name": "  ", "lat": 1, "lon": 1}}},
		{"zones": []any{map[string]any{"id": "zone.home", "name": "Home", "lat": 1}}},
		{"zones": []any{map[string]any{"id": "zone.home", "name": "Home", "lat": 91, "lon": 1}}},
		{"zones": []any{zone("zone.home", "Home", 1, 1), zone("zone.home", "Other", 2, 2)}},
	}
	for _, body := range bad {
		resp, out := e.do("PUT", "/api/v1/places/home-assistant", body)
		if resp.StatusCode != 400 || errCode(out) != "invalid_input" {
			t.Fatalf("%v = %d %v", body, resp.StatusCode, out)
		}
	}
	many := make([]map[string]any, maxZones+1)
	for i := range many {
		many[i] = zone("zone."+string(rune('a'+i%26))+string(rune('a'+i/26)), "Z", 1, 1)
	}
	if resp, out := e.do("PUT", "/api/v1/places/home-assistant", map[string]any{"zones": many}); resp.StatusCode != 400 {
		t.Fatalf("too many = %d %v", resp.StatusCode, out)
	}
	list, _ := e.sync.List(context.Background(), e.userID(), "place", true)
	if len(list) != 0 {
		t.Fatalf("a refused list wrote places: %v", list)
	}

	// Signed out, read and agent tokens.
	c := e.bearerClient()
	body := map[string]any{"zones": []any{zone("zone.home", "Home", 1, 1)}}
	if resp, out := c.do("PUT", "/api/v1/places/home-assistant", body); resp.StatusCode != 401 || errCode(out) != "unauthorized" {
		t.Fatalf("anonymous = %d %v", resp.StatusCode, out)
	}
	for _, scope := range []string{"read", "agent"} {
		if resp, out := c.do("PUT", "/api/v1/places/home-assistant", body, bearer(e.token(scope))...); resp.StatusCode != 403 || errCode(out) != "insufficient_scope" {
			t.Fatalf("%s token = %d %v", scope, resp.StatusCode, out)
		}
	}
	resp, out := c.do("PUT", "/api/v1/places/home-assistant", body, bearer(e.token("full"))...)
	c.mustStatus(resp, 200, out)

	// An encrypted account: places are content the server cannot write.
	resp, out = e.do("PUT", "/api/v1/encryption/keys", keyRecord(1, 1))
	e.mustStatus(resp, 201, out)
	resp, out = e.do("PUT", "/api/v1/places/home-assistant", map[string]any{"zones": []any{}})
	if resp.StatusCode != 409 || errCode(out) != "encryption_enabled" {
		t.Fatalf("encrypted = %d %v", resp.StatusCode, out)
	}
	if e.place(zonePlaceID(e.userID(), "zone.home")).Deleted() {
		t.Fatal("a refused list removed a zone")
	}
}
