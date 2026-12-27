package maps

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/OpenTodoApp/opentodo/internal/location"
	"github.com/OpenTodoApp/opentodo/internal/textutil"
)

// Result is one address found by search or reverse search, the shape the
// location editor shows and stores (task-locations "Setting a location").
type Result struct {
	Name    string  `json:"name"`
	Address string  `json:"address"`
	Lat     float64 `json:"lat"`
	Lon     float64 `json:"lon"`
}

// MaxQuery bounds a search text.
const MaxQuery = 200

// Address search services (OpenSpec change address-search-key). Photon is the
// default and needs nothing; Geoapify needs the owner's API key and is used only
// while one is stored.
const (
	GeocoderPhoton   = "photon"
	GeocoderGeoapify = "geoapify"
	// SecretGeoapifyKey names the key in the maps secrets file.
	SecretGeoapifyKey = "geoapify_key"
	// MaxKey bounds a pasted key.
	MaxKey = 200
)

// GeoapifyURL is Geoapify's API; tests point it at a fake.
var GeoapifyURL = "https://api.geoapify.com"

// photonLangs are the languages the public Photon instance answers in (it refuses
// any other `lang`, such as it or es, with 400 Bad Request); any
// other interface language gets Photon's default (local names).
var photonLangs = map[string]bool{"en": true, "de": true, "fr": true}

// Near is where results should rank first: a point the device already knows.
// It is rounded to about a kilometre before it leaves the server.
type Near struct{ Lat, Lon float64 }

func (n *Near) coarse() (lat, lon string, ok bool) {
	if n == nil || !location.ValidLat(n.Lat) || !location.ValidLon(n.Lon) {
		return "", "", false
	}
	return strconv.FormatFloat(n.Lat, 'f', 2, 64), strconv.FormatFloat(n.Lon, 'f', 2, 64), true
}

// isLang reports a two-letter language code, the only kind passed on.
func isLang(l string) bool {
	return len(l) == 2 && l[0] >= 'a' && l[0] <= 'z' && l[1] >= 'a' && l[1] <= 'z'
}

// Search sends the typed text to the geocoder and returns up to limit results,
// those near `near` first when it is given. Searches are never cached: what one
// user typed is not kept on disk.
func (s *Service) Search(ctx context.Context, q, lang string, limit int, near *Near) ([]Result, error) {
	e, err := s.enabled(ctx)
	if err != nil {
		return nil, err
	}
	q = strings.TrimSpace(q)
	if q == "" || utf8.RuneCountInString(q) > MaxQuery {
		return nil, fmt.Errorf("%w: q must be 1 to %d characters", ErrInvalid, MaxQuery)
	}
	if limit < 1 || limit > 10 {
		limit = 5
	}
	if e.Geocoder == GeocoderGeoapify {
		key, err := s.geoapifyKey()
		if err != nil {
			return nil, err
		}
		return s.geoapifySearch(ctx, key, q, lang, limit, near)
	}
	v := url.Values{"q": {q}, "limit": {strconv.Itoa(limit)}}
	if photonLangs[lang] {
		v.Set("lang", lang)
	}
	if lat, lon, ok := near.coarse(); ok {
		v.Set("lat", lat)
		v.Set("lon", lon)
	}
	return s.photon(ctx, strings.TrimRight(e.GeocoderURL, "/")+"/api?"+v.Encode())
}

// Reverse returns the nearest address to a point, or nil when there is none.
func (s *Service) Reverse(ctx context.Context, lat, lon float64, lang string) (*Result, error) {
	e, err := s.enabled(ctx)
	if err != nil {
		return nil, err
	}
	if !location.ValidLat(lat) || !location.ValidLon(lon) {
		return nil, fmt.Errorf("%w: lat must be from -90 to 90 and lon from -180 to 180", ErrInvalid)
	}
	var out []Result
	if e.Geocoder == GeocoderGeoapify {
		key, kerr := s.geoapifyKey()
		if kerr != nil {
			return nil, kerr
		}
		v := url.Values{"lat": {strconv.FormatFloat(lat, 'f', 6, 64)}, "lon": {strconv.FormatFloat(lon, 'f', 6, 64)}, "format": {"json"}, "limit": {"1"}, "apiKey": {key}}
		if isLang(lang) {
			v.Set("lang", lang)
		}
		out, err = s.geoapify(ctx, strings.TrimRight(GeoapifyURL, "/")+"/v1/geocode/reverse?"+v.Encode())
	} else {
		v := url.Values{"lat": {strconv.FormatFloat(lat, 'f', 6, 64)}, "lon": {strconv.FormatFloat(lon, 'f', 6, 64)}}
		if photonLangs[lang] {
			v.Set("lang", lang)
		}
		out, err = s.photon(ctx, strings.TrimRight(e.GeocoderURL, "/")+"/reverse?"+v.Encode())
	}
	if err != nil || len(out) == 0 {
		return nil, err
	}
	return &out[0], nil
}

// geoapifyKey reads the stored key ("" when none, or when no secrets file is wired).
func (s *Service) geoapifyKey() (string, error) {
	if s.keys == nil {
		return "", nil
	}
	return s.keys.Get(SecretGeoapifyKey)
}

// SetGeoapifyKey stores the owner's Geoapify key after one test search, so a key
// Geoapify refuses is never kept; "" removes the key. A test that cannot reach
// Geoapify keeps the key: only a refusal is a wrong key.
func (s *Service) SetGeoapifyKey(ctx context.Context, key string) error {
	if s.keys == nil {
		return fmt.Errorf("%w: this server cannot store a key", ErrInvalid)
	}
	key = strings.TrimSpace(key)
	if key == "" {
		return s.keys.Delete(SecretGeoapifyKey)
	}
	if len(key) > MaxKey || strings.ContainsAny(key, " \t\r\n") {
		return fmt.Errorf("%w: the key must be one word of at most %d characters", ErrInvalid, MaxKey)
	}
	if _, err := s.geoapifySearch(ctx, key, "Rome", "en", 1, nil); errors.Is(err, ErrRefused) {
		return fmt.Errorf("%w: Geoapify refused this key", ErrInvalid)
	}
	return s.keys.Set(SecretGeoapifyKey, key)
}

func (s *Service) geoapifySearch(ctx context.Context, key, q, lang string, limit int, near *Near) ([]Result, error) {
	v := url.Values{"text": {q}, "limit": {strconv.Itoa(limit)}, "format": {"json"}, "apiKey": {key}}
	if isLang(lang) {
		v.Set("lang", lang)
	}
	if lat, lon, ok := near.coarse(); ok {
		v.Set("bias", "proximity:"+lon+","+lat)
	}
	return s.geoapify(ctx, strings.TrimRight(GeoapifyURL, "/")+"/v1/geocode/autocomplete?"+v.Encode())
}

// geoapify reads a Geoapify answer in its json format. A place of its own (a
// café, a station) keeps its name and the rest of the address; an address is
// named by its first line ("Via Roma 10").
func (s *Service) geoapify(ctx context.Context, u string) ([]Result, error) {
	body, _, _, err := s.fetch(ctx, u)
	if err != nil {
		return nil, err
	}
	var res struct {
		Results []struct {
			Name      string  `json:"name"`
			Line1     string  `json:"address_line1"`
			Line2     string  `json:"address_line2"`
			Formatted string  `json:"formatted"`
			Lat       float64 `json:"lat"`
			Lon       float64 `json:"lon"`
		} `json:"results"`
	}
	if err := json.Unmarshal(body, &res); err != nil {
		return nil, fmt.Errorf("%w: the geocoder's answer is not JSON", ErrUnavailable)
	}
	out := []Result{}
	for _, f := range res.Results {
		if !location.ValidLat(f.Lat) || !location.ValidLon(f.Lon) {
			continue
		}
		name, addr := strings.TrimSpace(f.Name), strings.TrimSpace(f.Formatted)
		if name != "" && strings.TrimSpace(f.Line2) != "" && strings.TrimSpace(f.Line1) == name {
			addr = strings.TrimSpace(f.Line2)
		}
		if name == "" {
			name = strings.TrimSpace(f.Line1)
		}
		r := Result{Lat: location.Round6(f.Lat), Lon: location.Round6(f.Lon),
			Name:    textutil.TruncateRunes(name, location.MaxName, ""),
			Address: textutil.TruncateRunes(addr, location.MaxAddress, "")}
		if r.Name == "" && r.Address == "" {
			continue
		}
		out = append(out, r)
	}
	return out, nil
}

// photon reads a Photon (GeoJSON) answer.
func (s *Service) photon(ctx context.Context, u string) ([]Result, error) {
	body, _, _, err := s.fetch(ctx, u)
	if err != nil {
		return nil, err
	}
	var fc struct {
		Features []struct {
			Geometry struct {
				Coordinates []float64 `json:"coordinates"`
			} `json:"geometry"`
			Properties map[string]any `json:"properties"`
		} `json:"features"`
	}
	if err := json.Unmarshal(body, &fc); err != nil {
		return nil, fmt.Errorf("%w: the geocoder's answer is not GeoJSON", ErrUnavailable)
	}
	out := []Result{}
	for _, f := range fc.Features {
		if len(f.Geometry.Coordinates) < 2 {
			continue
		}
		lon, lat := f.Geometry.Coordinates[0], f.Geometry.Coordinates[1]
		if !location.ValidLat(lat) || !location.ValidLon(lon) {
			continue
		}
		r := Result{Lat: location.Round6(lat), Lon: location.Round6(lon), Address: address(f.Properties)}
		r.Name = textutil.TruncateRunes(prop(f.Properties, "name"), location.MaxName, "")
		if r.Name == "" {
			r.Name = textutil.TruncateRunes(firstLine(r.Address), location.MaxName, "")
		}
		if r.Name == "" && r.Address == "" {
			continue
		}
		out = append(out, r)
	}
	return out, nil
}

func prop(p map[string]any, k string) string {
	s, _ := p[k].(string)
	return strings.TrimSpace(s)
}

// address joins Photon's parts as "Street 1, 10121 City, Country". A road is its
// own street: Photon names it but gives it no street part, so its name leads the
// address (locations-map D3), and the address of a road found on the map reads
// "Via San Tommaso, 10121 Turin, Italy", not just the city.
func address(p map[string]any) string {
	var parts []string
	street := prop(p, "street")
	if street == "" && prop(p, "osm_key") == "highway" {
		street = prop(p, "name")
	}
	if n := prop(p, "housenumber"); street != "" && n != "" {
		street += " " + n
	}
	if street != "" {
		parts = append(parts, street)
	}
	city := strings.TrimSpace(prop(p, "postcode") + " " + cmp.Or(prop(p, "city"), prop(p, "town"), prop(p, "village"), prop(p, "district")))
	if city != "" {
		parts = append(parts, city)
	}
	if c := prop(p, "country"); c != "" {
		parts = append(parts, c)
	}
	return textutil.TruncateRunes(strings.Join(parts, ", "), location.MaxAddress, "")
}

func firstLine(s string) string {
	first, _, _ := strings.Cut(s, ",")
	return strings.TrimSpace(first)
}
