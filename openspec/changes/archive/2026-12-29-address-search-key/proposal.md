# Proposal

## Why

The maintainer, trying locations for a Nearby view (#3022, #2950): "adding a location does not work well. When I type the address I want it looked up in real time; clicking a result adds it with its GPS coordinates. These services are paid, so let us put in our own API key to turn them on."

Today the Locations page's **New location** form has a plain Address field: what is typed is kept as text, nothing is looked up and no coordinates are set, so the location has no point and no location reminder or nearby list can use it. The task editor does look addresses up, through the free public Photon, which ranks results from anywhere in the world and finds house numbers unreliably.

## What Changes

- **Address lookup in the location form.** With maps on, the Address field of New location and Edit looks the address up as it is typed and lists the results under it; picking one fills the address, the coordinates (moving the draft pin on the wide page) and the name when none is typed. Typing on keeps plain text, as today; with maps off it is the plain field it was.
- **Results near you first.** Address searches, in the form and in a task's location editor, send a point the results should be near: the device's position when the user has already allowed it (never asking), otherwise their first saved location with coordinates. The point is rounded to about a kilometre before it leaves the device and again on the server.
- **Geoapify with your own key.** Settings → Server → Maps gets an **Address search** choice: Photon (free, the default, unchanged) or Geoapify (your API key). The key is tested once before it is kept, stored in the server's secrets file, never returned, and removable. Geoapify answers only while a key is stored; its results show "Powered by Geoapify", as its free plan asks.

Not **BREAKING**: no new op field, entity or mandatory env var, no new dependency; the settings answer gains two fields and the search route an optional parameter.

Out of scope: a Nearby view and search-type locations (#3022, #2950); other paid services (Google and Mapbox forbid keeping coordinates without a separate licence); a variable for the key (Settings only).

Roadmap: adds an `address-search-key` row to the locations work in [ROADMAP.md](../../../ROADMAP.md).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-locations`: added requirements "Address lookup in the location form", "Address search near the user" and "Address search with an API key".

## Impact

- Server: `internal/maps` (Geoapify search and reverse, `Near` bias, key in `<data>/secrets/maps.json`, refused status), `internal/httpapi/maproutes` (settings fields, `near`, `attribution`), `internal/tenant/services` (wiring).
- Web: `app/locations/AddressField.tsx` (new), `PlacesView`, `LocationEditor`, `MapsSettings`, `lib/locations.ts`, `lib/api.ts`, catalogs.
- Docs: `docs/locations-and-places.md`, `docs/self-hosting/maps.md`, `docs/api.md`.
