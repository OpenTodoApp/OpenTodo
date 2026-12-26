## Why

"Open in maps" always goes to a phone's `geo:` handler, Apple Maps on an iPhone or iPad, or openstreetmap.org on a computer (#3553). People who use Google Maps, or a provider common where they live (Yandex Maps, 2GIS), cannot open a place in it.

## What Changes

- Settings → Features → Maps gains "Open in maps": Automatic (today's behaviour), OpenStreetMap, Google Maps, Apple Maps, or Custom with a link of the person's own that holds `{lat}` and `{lon}`.
- The choice is kept on the device, like other device preferences, and never synced.
- A custom link must be https with both coordinates; until it is, the last usable choice stays.

## Impact

- Web: `lib/locations.ts` (`openInMapsHref`, the stored choice), `app/locations/MapsSettings.tsx`, `app/settingsIndex.ts`, catalogs (one new message).
- The public task page keeps openstreetmap.org: it is read by people with no settings.
- No op, route, server setting or dependency. Links open as before, as a navigation the person chose; nothing is fetched.
