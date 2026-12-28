package httpapi

import (
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/config"
)

// agent-locations: an address an assistant writes gets its point from the
// server's own address search, and only while maps are on.
func TestAgentLocationAddressSearch(t *testing.T) {
	f := newFakeMapProvider(t)
	e := mapsEnv(t, f, config.MapsConfig{}, 2*time.Second)
	e.register("owner@example.com")
	e.allowWrites(true)
	e.allowMyAssistants(true)
	_, secret := e.namedToken("Desk assistant", "agent")
	out := e.mustTool(secret, "create_tasks", map[string]any{"items": []any{map[string]any{"title": "Visit",
		"location": map[string]any{"name": "Cathedral", "address": "Piazza del Duomo, Milano"}}}})
	id := out["ids"].([]any)[0].(string)
	loc := e.task(id)["location"].(map[string]any)
	if loc["lat"] != 45.46 || loc["lon"] != 9.19 || loc["name"] != "Cathedral" || loc["address"] != "Piazza del Duomo, Milano" {
		t.Fatalf("stored location = %v", loc)
	}
	if locs, _ := out["locations"].([]any); len(locs) != 1 || locs[0].(map[string]any)["found"] != true {
		t.Fatalf("result = %v", out)
	}
	hits := f.hits.Load()

	// Maps off for the server: nothing leaves it, the address stays as written.
	resp, body := e.do("PUT", "/api/v1/settings/maps", map[string]any{"enabled": false})
	e.mustStatus(resp, 200, body)
	out = e.mustTool(secret, "create_tasks", map[string]any{"items": []any{map[string]any{"title": "Visit again",
		"location": map[string]any{"address": "Piazza della Scala, Milano"}}}})
	id = out["ids"].([]any)[0].(string)
	if loc := e.task(id)["location"].(map[string]any); loc["lat"] != nil || loc["address"] != "Piazza della Scala, Milano" {
		t.Fatalf("maps off, stored location = %v", loc)
	}
	if f.hits.Load() != hits {
		t.Fatal("a search left the server with maps off")
	}
}

// A keyed create whose address got a point replays as the same create, even
// when the search would answer differently now (agent-locations D5).
func TestAgentLocationKeyedReplay(t *testing.T) {
	f := newFakeMapProvider(t)
	e := mapsEnv(t, f, config.MapsConfig{}, 2*time.Second)
	e.register("owner@example.com")
	e.allowWrites(true)
	e.allowMyAssistants(true)
	_, secret := e.namedToken("Desk assistant", "agent")
	c := e.bearerClient()
	body := map[string]any{"title": "Visit", "location": map[string]any{"name": "Cathedral", "address": "Piazza del Duomo, Milano"}}
	resp, first := c.do("POST", "/api/v1/tasks", body, append(bearer(secret), keyHeader("loc1")...)...)
	e.mustStatus(resp, 201, first)
	if loc := e.task(first["id"].(string))["location"].(map[string]any); loc["lat"] != 45.46 {
		t.Fatalf("stored location = %v", loc)
	}
	hits := f.hits.Load()
	resp, out := e.do("PUT", "/api/v1/settings/maps", map[string]any{"enabled": false})
	e.mustStatus(resp, 200, out)
	resp, second := c.do("POST", "/api/v1/tasks", body, append(bearer(secret), keyHeader("loc1")...)...)
	e.mustStatus(resp, 200, second)
	if resp.Header.Get(ReplayedHeader) != "true" || second["id"] != first["id"] {
		t.Fatalf("replay = %v (%s)", second, resp.Header.Get(ReplayedHeader))
	}
	if f.hits.Load() != hits {
		t.Fatal("the replay searched")
	}
}
