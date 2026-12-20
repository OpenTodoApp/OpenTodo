package maps

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"github.com/OpenTodoApp/opentodo/internal/config"
)

const testGeoapifyKey = "geoapify-TEST-key-never-shown"

// fakeGeoapify answers like Geoapify's autocomplete and reverse in json format,
// refusing any key but testGeoapifyKey with 401, and records the queries.
func fakeGeoapify(t *testing.T) (*httptest.Server, func() []string) {
	t.Helper()
	var mu sync.Mutex
	var seen []string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		seen = append(seen, r.URL.Path+"?"+r.URL.RawQuery)
		mu.Unlock()
		if r.URL.Query().Get("apiKey") != testGeoapifyKey || r.URL.Query().Get("format") != "json" {
			http.Error(w, `{"statusCode":401}`, http.StatusUnauthorized)
			return
		}
		switch r.URL.Path {
		case "/v1/geocode/autocomplete":
			_, _ = w.Write([]byte(`{"results":[
				{"name":"Caffè Mulassano","address_line1":"Caffè Mulassano","address_line2":"Piazza Castello 15, 10123 Torino TO, Italia","formatted":"Caffè Mulassano, Piazza Castello 15, 10123 Torino TO, Italia","lat":45.0712345678,"lon":7.6845},
				{"address_line1":"Via Roma 10","address_line2":"10121 Torino TO, Italia","formatted":"Via Roma 10, 10121 Torino TO, Italia","lat":45.068,"lon":7.682},
				{"name":"Nowhere","lat":120,"lon":7}]}`))
		case "/v1/geocode/reverse":
			_, _ = w.Write([]byte(`{"results":[{"address_line1":"Via Po 3","address_line2":"10124 Torino TO, Italia","formatted":"Via Po 3, 10124 Torino TO, Italia","lat":45.0691,"lon":7.6889}]}`))
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(srv.Close)
	return srv, func() []string { mu.Lock(); defer mu.Unlock(); return append([]string(nil), seen...) }
}

// address-search-key: Geoapify with the owner's key; Photon until a key is stored.
func TestGeoapifySearch(t *testing.T) {
	g, seen := fakeGeoapify(t)
	old := GeoapifyURL
	GeoapifyURL = g.URL
	t.Cleanup(func() { GeoapifyURL = old })
	f := newFake(t)
	s := newService(t, f, config.MapsConfig{}, false, 0)
	ctx := context.Background()

	// Chosen without a key: Photon still answers.
	if err := s.Save(ctx, Settings{Enabled: true, Geocoder: GeocoderGeoapify}); err != nil {
		t.Fatal(err)
	}
	if e, _ := s.Effective(ctx); e.Geocoder != GeocoderPhoton || e.GeocoderKeySet {
		t.Fatalf("no key = %+v", e)
	}
	if res, err := s.Search(ctx, "Duomo", "it", 5, nil); err != nil || len(res) != 1 || res[0].Name != "Piazza del Duomo" {
		t.Fatalf("photon without a key = %+v %v", res, err)
	}

	// A refused key is not kept, and the error never names it.
	err := s.SetGeoapifyKey(ctx, "wrong-key")
	if !errors.Is(err, ErrInvalid) || strings.Contains(err.Error(), "wrong-key") {
		t.Fatalf("refused key = %v", err)
	}
	if e, _ := s.Effective(ctx); e.GeocoderKeySet {
		t.Fatal("a refused key was stored")
	}
	if err := s.SetGeoapifyKey(ctx, "two words"); !errors.Is(err, ErrInvalid) {
		t.Fatalf("key with a space = %v", err)
	}

	if err := s.SetGeoapifyKey(ctx, "  "+testGeoapifyKey+"\n"); err != nil {
		t.Fatal(err)
	}
	e, _ := s.Effective(ctx)
	if e.Geocoder != GeocoderGeoapify || !e.GeocoderKeySet {
		t.Fatalf("with a key = %+v", e)
	}
	raw, _ := json.Marshal(e)
	if strings.Contains(string(raw), testGeoapifyKey) {
		t.Fatal("the key is in the settings answer")
	}

	res, err := s.Search(ctx, "via roma", "it", 5, &Near{Lat: 45.071234, Lon: 7.684567})
	if err != nil || len(res) != 2 {
		t.Fatalf("search = %+v %v", res, err)
	}
	if r := res[0]; r.Name != "Caffè Mulassano" || r.Address != "Piazza Castello 15, 10123 Torino TO, Italia" || r.Lat != 45.071235 {
		t.Fatalf("place = %+v", r)
	}
	if r := res[1]; r.Name != "Via Roma 10" || r.Address != "Via Roma 10, 10121 Torino TO, Italia" {
		t.Fatalf("address = %+v", r)
	}
	last := seen()[len(seen())-1]
	if !strings.Contains(last, "bias=proximity%3A7.68%2C45.07") || !strings.Contains(last, "lang=it") {
		t.Fatalf("query = %s (the bias is rounded to about a kilometre, any language passes)", last)
	}

	r, err := s.Reverse(ctx, 45.0691, 7.6889, "it")
	if err != nil || r == nil || r.Name != "Via Po 3" {
		t.Fatalf("reverse = %+v %v", r, err)
	}

	// Back to Photon: the key stays, Photon answers; removing the key works.
	if err := s.Save(ctx, Settings{Enabled: true}); err != nil {
		t.Fatal(err)
	}
	if e, _ := s.Effective(ctx); e.Geocoder != GeocoderPhoton || !e.GeocoderKeySet {
		t.Fatalf("photon chosen = %+v", e)
	}
	if err := s.SetGeoapifyKey(ctx, ""); err != nil {
		t.Fatal(err)
	}
	if e, _ := s.Effective(ctx); e.GeocoderKeySet {
		t.Fatal("key not removed")
	}
	if err := s.Save(ctx, Settings{Enabled: true, Geocoder: "google"}); !errors.Is(err, ErrInvalid) {
		t.Fatalf("unknown geocoder = %v", err)
	}
}

// Photon gets the rounded point as its lat/lon bias.
func TestPhotonNear(t *testing.T) {
	var got string
	f := newFake(t)
	s := newService(t, f, config.MapsConfig{}, false, 0)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = r.URL.RawQuery
		_, _ = w.Write([]byte(`{"features":[]}`))
	}))
	t.Cleanup(srv.Close)
	s.env.GeocoderURL = srv.URL
	if _, err := s.Search(context.Background(), "Via Roma", "en", 5, &Near{Lat: 45.07123, Lon: 7.68456}); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(got, "lat=45.07") || !strings.Contains(got, "lon=7.68&") && !strings.HasSuffix(got, "lon=7.68") {
		t.Fatalf("photon query = %s", got)
	}
	if _, err := s.Search(context.Background(), "Via Roma", "en", 5, &Near{Lat: 95, Lon: 7}); err != nil || strings.Contains(got, "lat=95") {
		t.Fatalf("an invalid point is dropped: %s %v", got, err)
	}
}
