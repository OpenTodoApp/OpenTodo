package httpapi

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/OpenTodoApp/opentodo/internal/config"
	"github.com/OpenTodoApp/opentodo/internal/httpapi/maproutes"
	"github.com/OpenTodoApp/opentodo/internal/maps"
	"github.com/OpenTodoApp/opentodo/internal/settings"
)

// fakeMapProvider is a stand-in for OpenFreeMap and Photon (no real network).
type fakeMapProvider struct {
	srv     *httptest.Server
	hits    atomic.Int64
	leaked  atomic.Bool
	timeout atomic.Bool
}

func newFakeMapProvider(t *testing.T) *fakeMapProvider {
	f := &fakeMapProvider{}
	f.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		f.hits.Add(1)
		if r.Header.Get("Cookie") != "" || r.Header.Get("Authorization") != "" || r.Header.Get("X-Forwarded-For") != "" {
			f.leaked.Store(true)
		}
		if f.timeout.Load() {
			time.Sleep(300 * time.Millisecond)
		}
		base := "http://" + r.Host
		switch {
		case r.URL.Path == "/style":
			_, _ = w.Write([]byte(`{"version":8,"sources":{"omt":{"type":"vector","tiles":["` + base + `/t/{z}/{x}/{y}.pbf"],"attribution":"OpenStreetMap"}},"layers":[]}`))
		case r.URL.Path == "/style-elsewhere":
			// The style points the tiles at another name for a loopback address.
			_, port, _ := strings.Cut(r.Host, ":")
			_, _ = w.Write([]byte(`{"version":8,"sources":{"omt":{"type":"vector","tiles":["http://localhost:` + port + `/t/{z}/{x}/{y}.pbf"]}},"layers":[]}`))
		case strings.HasPrefix(r.URL.Path, "/t/"):
			_, _ = w.Write([]byte("tile"))
		case r.URL.Path == "/api":
			_, _ = w.Write([]byte(`{"features":[{"geometry":{"coordinates":[9.19,45.46]},"properties":{"name":"Duomo","city":"Milano"}}]}`))
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(f.srv.Close)
	return f
}

// mapsEnv is a server whose map proxy talks to the fake provider.
func mapsEnv(t *testing.T, f *fakeMapProvider, env config.MapsConfig, timeout time.Duration) *env {
	t.Helper()
	env.TilesURL, env.GeocoderURL = f.srv.URL+"/style", f.srv.URL
	var svc *maps.Service
	keys := settings.NewSecretsFile(t.TempDir(), "maps")
	e := newEnvWith(t, true, func(s *Server) {
		svc = maps.New(settings.New(s.sync.DB()), keys, env, false, &http.Client{Timeout: timeout},
			maps.NewCache(filepath.Join(t.TempDir(), "cache", "maps"), 0), "test")
		s.maps = svc
	})
	return e
}

// task-locations "Map proxy": every scenario.
func TestMapProxyRoutes(t *testing.T) {
	f := newFakeMapProvider(t)
	e := mapsEnv(t, f, config.MapsConfig{}, 2*time.Second)

	// Signed-out request: 401 and nothing fetched.
	resp, out := e.do("GET", "/api/v1/maps/tiles/1/0/0.pbf", nil)
	e.mustStatus(resp, 401, out)
	if f.hits.Load() != 0 {
		t.Fatal("a signed-out request reached the provider")
	}

	e.register("owner@example.com")
	resp, out = e.do("GET", "/api/v1/me", nil)
	e.mustStatus(resp, 200, out)
	if out["maps"] != true {
		t.Fatalf("me.maps = %v", out["maps"])
	}
	resp, out = e.do("GET", "/api/v1/maps/style", nil)
	e.mustStatus(resp, 200, out)
	if src := out["sources"].(map[string]any)["omt"].(map[string]any); src["tiles"].([]any)[0] != maps.TilesPath {
		t.Fatalf("style = %v", out)
	}
	resp, _ = e.do("GET", "/api/v1/maps/tiles/1/0/0.pbf", nil)
	if resp.StatusCode != 200 || resp.Header.Get("Content-Type") != "application/x-protobuf" {
		t.Fatalf("tile status %d, type %q", resp.StatusCode, resp.Header.Get("Content-Type"))
	}
	resp, out = e.do("GET", "/api/v1/maps/search?q=Duomo&lang=it", nil)
	e.mustStatus(resp, 200, out)
	if res := out["results"].([]any); len(res) != 1 || res[0].(map[string]any)["name"] != "Duomo" {
		t.Fatalf("search = %v", out)
	}
	resp, out = e.do("GET", "/api/v1/maps/search?q=", nil)
	e.mustStatus(resp, 400, out)
	resp, out = e.do("GET", "/api/v1/maps/reverse?lat=x&lon=1", nil)
	e.mustStatus(resp, 400, out)
	if f.leaked.Load() {
		t.Fatal("a cookie, token or forwarded address reached the provider")
	}

	// Search rate limit: per user, other users unaffected.
	// Three searches were sent above (one empty, one bad reverse): they count too.
	for i := 3; i < maproutes.SearchesPerMinute; i++ {
		resp, out = e.do("GET", "/api/v1/maps/search?q=Duomo", nil)
		e.mustStatus(resp, 200, out)
	}
	resp, out = e.do("GET", "/api/v1/maps/search?q=Duomo", nil)
	e.mustStatus(resp, 429, out)
	if code(out) != "rate_limited" {
		t.Fatalf("code = %v", out)
	}
	other, _ := e.joinAs("other@example.com")
	resp, out = other.do("GET", "/api/v1/maps/search?q=Duomo", nil)
	other.mustStatus(resp, 200, out)
	// Members cannot change the switch.
	resp, out = other.do("PUT", "/api/v1/settings/maps", map[string]any{"enabled": false})
	other.mustStatus(resp, 403, out)

	// Maps turned off by the owner: 404 maps_disabled and nothing leaves the server.
	resp, out = e.do("PUT", "/api/v1/settings/maps", map[string]any{"enabled": false})
	e.mustStatus(resp, 200, out)
	hits := f.hits.Load()
	for _, p := range []string{"/api/v1/maps/style", "/api/v1/maps/search?q=x", "/api/v1/maps/tiles/2/1/1.pbf"} {
		resp, out = e.do("GET", p, nil)
		e.mustStatus(resp, 404, out)
		if code(out) != "maps_disabled" {
			t.Fatalf("%s: %v", p, out)
		}
	}
	if f.hits.Load() != hits {
		t.Fatal("a request left the server with maps off")
	}
	resp, out = e.do("GET", "/api/v1/me", nil)
	e.mustStatus(resp, 200, out)
	if out["maps"] != false {
		t.Fatalf("me.maps with maps off = %v", out["maps"])
	}
	resp, out = e.do("PUT", "/api/v1/settings/maps", map[string]any{"enabled": true, "tiles_url": "ftp://x"})
	e.mustStatus(resp, 400, out)
}

// private-network-reach "Map proxy network reach": the server's real
// client reaches the owner's own provider host on the local network, but not
// a local address that the provider's style names, and a hosted tenant's
// provider never reaches the host's network.
func TestMapProxyPrivateTargets(t *testing.T) {
	f := newFakeMapProvider(t)
	e := newEnvWith(t, true)
	e.register("owner@example.com")
	resp, out := e.do("PUT", "/api/v1/settings/maps", map[string]any{"enabled": true, "tiles_url": f.srv.URL + "/style-elsewhere", "geocoder_url": f.srv.URL})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("GET", "/api/v1/maps/style", nil)
	e.mustStatus(resp, 200, out)
	resp, out = e.do("GET", "/api/v1/maps/search?q=Duomo", nil)
	e.mustStatus(resp, 200, out)
	hits := f.hits.Load()
	resp, out = e.do("GET", "/api/v1/maps/tiles/1/0/0.pbf", nil)
	e.mustStatus(resp, 502, out)
	if f.hits.Load() != hits {
		t.Fatal("a tile URL from the provider's style reached a local address")
	}

	hosted := newEnvWith(t, true, asHosted)
	hosted.register("owner@example.com")
	resp, out = hosted.do("PUT", "/api/v1/settings/maps", map[string]any{"enabled": true, "tiles_url": f.srv.URL + "/style", "geocoder_url": f.srv.URL})
	hosted.mustStatus(resp, 200, out)
	hits = f.hits.Load()
	for _, p := range []string{"/api/v1/maps/style", "/api/v1/maps/search?q=Duomo"} {
		resp, out = hosted.do("GET", p, nil)
		hosted.mustStatus(resp, 502, out)
	}
	if f.hits.Load() != hits {
		t.Fatal("a hosted tenant's map provider reached the host's network")
	}
}

// "Provider unreachable": 502 maps_unavailable for anything not in the cache.
func TestMapProxyProviderUnreachable(t *testing.T) {
	f := newFakeMapProvider(t)
	e := mapsEnv(t, f, config.MapsConfig{}, 100*time.Millisecond)
	e.register("owner@example.com")
	f.timeout.Store(true)
	resp, out := e.do("GET", "/api/v1/maps/style", nil)
	e.mustStatus(resp, 502, out)
	if code(out) != "maps_unavailable" {
		t.Fatalf("code = %v", out)
	}
}

// A page's map routes run the checks of every page route: a deleted task, or
// one without a place, has no map.
func TestTaskPageMapNeedsAUsableTask(t *testing.T) {
	f := newFakeMapProvider(t)
	e := mapsEnv(t, f, config.MapsConfig{}, 2*time.Second)
	e.register("alice@example.com")
	task := personalTask(t, e, map[string]any{"title": "Fix the gate", "location": map[string]any{"name": "Gate", "lat": 45.46, "lon": 9.19}})
	secret, _ := publishPage(t, e, task, map[string]any{"rights": "view"})
	noPlace := personalTask(t, e, map[string]any{"title": "Paint the fence"})
	noPlaceSecret, _ := publishPage(t, e, noPlace, map[string]any{"rights": "view"})
	guest := newClientAt(e, "10.8.0.1")
	style, tile := "/api/v1/pages/"+secret+"/maps/style", "/api/v1/pages/"+secret+"/maps/tiles/1/0/0.pbf"
	for _, p := range []string{style, tile} {
		if resp, out := guest.do("GET", p, nil); resp.StatusCode != 200 {
			t.Fatalf("%s = %d %v", p, resp.StatusCode, out)
		}
	}
	if resp, out := guest.do("GET", "/api/v1/pages/"+noPlaceSecret+"/maps/style", nil); resp.StatusCode != 404 || code(out) != "page_invalid" {
		t.Fatalf("no place = %d %v", resp.StatusCode, out)
	}
	resp, out := e.do("DELETE", "/api/v1/tasks/"+task, nil)
	e.mustStatus(resp, 204, out)
	for _, p := range []string{style, tile} {
		if resp, out := guest.do("GET", p, nil); resp.StatusCode != 404 || code(out) != "page_invalid" {
			t.Fatalf("deleted task %s = %d %v", p, resp.StatusCode, out)
		}
	}
}

// "Map switches": a variable locks the switch, shown read-only in Settings.
func TestMapsSettingLockedByVariable(t *testing.T) {
	f := newFakeMapProvider(t)
	off := false
	e := mapsEnv(t, f, config.MapsConfig{Enabled: &off}, time.Second)
	e.register("owner@example.com")
	resp, out := e.do("GET", "/api/v1/settings/maps", nil)
	e.mustStatus(resp, 200, out)
	if out["enabled"] != false || !strings.Contains(strings.Join(toStrings(out["locked"]), ","), "enabled") {
		t.Fatalf("setting = %v", out)
	}
}

func TestPermissionsPolicyAllowsGeolocationForSelf(t *testing.T) {
	e := newEnv(t, true)
	resp, _ := e.do("GET", "/healthz", nil)
	if got := resp.Header.Get("Permissions-Policy"); got != "camera=(), geolocation=(self)" {
		t.Fatalf("Permissions-Policy = %q", got)
	}
}

// The export carries places (task-locations "Places", "Export round trip").
func TestExportIncludesPlaces(t *testing.T) {
	e := newEnv(t, true)
	e.register("owner@example.com")
	resp, out := e.do("POST", "/api/v1/sync", map[string]any{"device": "d1", "ops": []map[string]any{
		{"id": "o1", "entity": "place", "entityId": "pl1", "field": "name", "value": "Office", "ts": 100, "device": "d1"},
		{"id": "o2", "entity": "task", "entityId": "t1", "field": "location", "value": map[string]any{"name": "Office", "place_id": "pl1"}, "ts": 100, "device": "d1"},
	}})
	e.mustStatus(resp, 200, out)
	resp, out = e.do("GET", "/api/v1/export", nil)
	e.mustStatus(resp, 200, out)
	places, _ := out["places"].([]any)
	if len(places) != 1 {
		t.Fatalf("export places = %v", out["places"])
	}
}

func code(out map[string]any) string {
	errObj, _ := out["error"].(map[string]any)
	c, _ := errObj["code"].(string)
	return c
}

func toStrings(v any) []string {
	var out []string
	list, _ := v.([]any)
	for _, x := range list {
		s, _ := x.(string)
		out = append(out, s)
	}
	return out
}

// address-search-key: the owner stores a Geoapify key in Settings → Server → Maps;
// the answer says only whether one is stored, a refused key is not kept, and a
// member cannot set one.
func TestMapsGeoapifyKeySetting(t *testing.T) {
	const key = "geoapify-TEST-key-never-shown"
	g := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("apiKey") != key {
			http.Error(w, "{}", http.StatusUnauthorized)
			return
		}
		_, _ = w.Write([]byte(`{"results":[{"address_line1":"Via Roma 10","formatted":"Via Roma 10, 10121 Torino, Italia","lat":45.068,"lon":7.682}]}`))
	}))
	t.Cleanup(g.Close)
	old := maps.GeoapifyURL
	maps.GeoapifyURL = g.URL
	t.Cleanup(func() { maps.GeoapifyURL = old })

	f := newFakeMapProvider(t)
	e := mapsEnv(t, f, config.MapsConfig{}, 2*time.Second)
	e.register("owner@example.com")

	resp, out := e.do("PUT", "/api/v1/settings/maps", map[string]any{"enabled": true, "geocoder": "geoapify", "geocoder_key": "wrong"})
	e.mustStatus(resp, 400, out)
	resp, out = e.do("GET", "/api/v1/settings/maps", nil)
	e.mustStatus(resp, 200, out)
	if out["geocoder_key_set"] != false || out["geocoder"] != "photon" {
		t.Fatalf("after a refused key = %v", out)
	}

	resp, out = e.do("PUT", "/api/v1/settings/maps", map[string]any{"enabled": true, "geocoder": "geoapify", "geocoder_key": key})
	e.mustStatus(resp, 200, out)
	if out["geocoder_key_set"] != true || out["geocoder"] != "geoapify" {
		t.Fatalf("with a key = %v", out)
	}
	raw, _ := json.Marshal(out)
	if strings.Contains(string(raw), key) {
		t.Fatal("the key came back to the browser")
	}
	resp, out = e.do("GET", "/api/v1/maps/search?q=via+roma&near=45.07,7.68", nil)
	e.mustStatus(resp, 200, out)
	if res, _ := out["results"].([]any); len(res) != 1 || res[0].(map[string]any)["name"] != "Via Roma 10" {
		t.Fatalf("search through Geoapify = %v", out)
	}
	if a, _ := out["attribution"].(map[string]any); a["name"] != "Geoapify" {
		t.Fatalf("Geoapify is not credited: %v", out)
	}

	other, _ := e.joinAs("other@example.com")
	resp, out = other.do("PUT", "/api/v1/settings/maps", map[string]any{"enabled": true, "geocoder_key": key})
	other.mustStatus(resp, 403, out)
}
