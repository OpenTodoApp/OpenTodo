## 1. Server

- [x] 1.1 Geoapify search and reverse, `Near` rounded bias for Photon and Geoapify, key in the `maps` secrets file tested before it is kept, errors without the URL (`go test ./internal/maps -run 'Geoapify|PhotonNear'`)
- [x] 1.2 Settings route: `geocoder`, `geocoder_key_set`, `geocoder_key`; search `near` and `attribution`; audit without the key (`go test ./internal/httpapi -run MapsGeoapifyKeySetting`)

## 2. Web

- [x] 2.1 `AddressField` in the location form: lookup as typed, pick fills address, coordinates and an empty name; nothing with maps off (vitest `src/app/locations/places.test.tsx` "New location: address search")
- [x] 2.2 Task editor: results near the user, "Powered by Geoapify" (vitest `src/app/locations/locationEditor.test.tsx`)
- [x] 2.3 Settings → Server → Maps: Address search choice, key field, Remove the key; strings in every catalog (vitest `places.test.tsx` "switches address search to Geoapify", `node scripts/i18n-check.mjs`)
- [x] 2.4 "© OpenStreetMap contributors" beside every search's results, before "Powered by Geoapify" (vitest `locationEditor.test.tsx`, `places.test.tsx` "New location: address search")

## 3. Docs

- [x] 3.1 `docs/locations-and-places.md`, `docs/self-hosting/maps.md`, `docs/api.md`; changelog `changelog.d/Added/address-search-key.md`; ROADMAP row; `make docs`

## 4. Check

- [ ] 4.1 `go test ./...`, `npm test`, `npm run typecheck`, `npm run lint` in web/, `make i18n-check`, `make openspec-validate`
- [x] 4.2 Shots of New location with results and of Settings → Server → Maps at 1280 and 390 px, light and dark, before and after
