# Proposal

## Why

People who run Home Assistant already keep their places there as zones (Home, Work, the gym). To use them for a task's location or a location reminder they have to make the same places again in OpenTodo's Locations page and keep both lists in step by hand ([#2188](https://github.com/OpenTodoApp/OpenTodo/issues/2188), following #817). The issue asks for a one-way sync: Home Assistant is the source, its zones are offered in the location picker with their names and coordinates, additions, renames and removals follow, a removed zone is no longer offered while tasks that use it keep their location, and free-form locations stay.

## What Changes

- **`PUT /api/v1/places/home-assistant`** takes Home Assistant's whole zone list (`{zones: [{id, name, lat, lon}]}`) and makes the account's Home Assistant locations match it, writing the difference as ordinary `place` ops in one strict batch: a new zone is created, a renamed or moved one changes only that field, a missing one is deleted (a tombstone, so tasks keep the location they copied), one that comes back is restored. Each zone has one place id per account (a name id), so a repeated or concurrent list writes the same places, and an unchanged list writes nothing. A session or a `full` token; `read` and `agent` tokens are refused; an end-to-end encrypted account is refused (places are content).
- **`place.managed_by`**, an additive op field: `""` for a place the user made, `"homeassistant"` for a zone. Places the user made are never touched by the route.
- **The Locations page** keeps such a place's Move up and Move down, and disables Edit and Delete with the reason "Change it in Home Assistant."; its pin does not drag on the map. It is offered in the location editor like any saved location.
- **Docs:** the Home Assistant page gets a Zones section, with an automation that sends the list until the integration does; the Locations page and the API reference name the route.

The server makes no request to Home Assistant. Home Assistant (the integration, or an automation) sends the list, over the token the integration already uses. No new environment variable, no new outbound target, no new setting.

## Out of scope

- Writing OpenTodo's locations back to Home Assistant (two-way sync).
- A zone's radius and passive flag; location reminders keep their own radius.
- The integration's side (`OpenTodoApp/opentodo-homeassistant`): sending the list when it starts and when a zone changes is a follow-up there. Nothing changes in the add-on repository (`OpenTodoApp/opentodo-homeassistant-addons`).
- Other sources of managed places.

ROADMAP: a new row under **Now** for this change ([#2188](https://github.com/OpenTodoApp/OpenTodo/issues/2188)).

No **BREAKING** change: one additive op field, one new route, no new environment variable.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-locations`: a new requirement, "Home Assistant zones as saved locations".

## Impact

- Server: `internal/httpapi/places.go` (the route and its planner), `internal/sync/ops.go` (`place.managed_by`), the generated op schema and the v1 surface.
- Web: `web/src/lib/locations.ts` (`placeManaged`), `web/src/app/locations/PlacesView.tsx`, one new message in every catalogue.
- Docs: `docs/home-assistant.md`, `docs/locations-and-places.md`, `docs/api.md`.
