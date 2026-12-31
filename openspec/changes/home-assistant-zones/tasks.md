# Tasks

## 1. Server

- [x] 1.1 `place.managed_by` in `internal/sync/ops.go` (D2), the generated op schema and fixture. Verify: `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, then `go test ./internal/sync`.
- [x] 1.2 `PUT /api/v1/places/home-assistant` in `internal/httpapi/places.go`: validation, the encrypted refusal and `planZones` (D3, D5) in one `applyREST` batch. Verify: `TestHomeAssistantZonesFollowTheList` and `TestHomeAssistantZonesRefused` in `internal/httpapi/places_test.go` (first list, same list, rename, removal with the task's copy kept, restore after the other places, empty list, the user's own place untouched; invalid lists, 401, `read` and `agent` 403, `full` token, encrypted 409); `go test ./internal/httpapi`.
- [x] 1.3 The v1 surface and the API doc test. Verify: `go test ./internal/httpapi -run 'TestV1SurfaceIsAdditive|TestEveryRouteIsInTheAPIDoc'`.

## 2. Web

- [x] 2.1 `placeManaged` in `web/src/lib/locations.ts`; the Locations page disables Edit and Delete with "Change it in Home Assistant." and keeps Move up and Move down; the selected zone's pin does not drag (D4). Verify: the zone tests in `web/src/app/locations/places.test.tsx` and `locationsMap.test.tsx`; `npm test -- src/app/locations`, `npm run typecheck` and `npm run lint` in web/.
- [x] 2.2 The message in every catalogue. Verify: `make i18n-check`.

## 3. Docs

- [x] 3.1 `docs/home-assistant.md` (Zones, with the automation), `docs/locations-and-places.md`, `docs/api.md`; `changelog.d/Added/home-assistant-zones.md`; the ROADMAP row. Verify: `make docs` and `make docs-check`.
- [ ] 3.2 Follow-up outside this repository: the integration (`OpenTodoApp/opentodo-homeassistant`) sends the zone list when it starts and when a zone is added, changed or removed; the Home Assistant guide then names the version and drops the automation. Verify: in that repository.
- [x] 3.3 Look at the Locations page with a Home Assistant zone at 1280 and 390 px in light and dark (`make shots`). Verify: the shots in the pull request. Done 2026-12-29 with two zones sent to `PUT /api/v1/places/home-assistant`: they list and pin like any location (shots in the project files, finire-lavori/home-assistant-zones).
