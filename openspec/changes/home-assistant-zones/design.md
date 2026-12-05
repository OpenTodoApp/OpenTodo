# Design

## Context

- Saved locations are `place` entities (`task-locations` D1): personal, synced as ops, `name`, `address` and `geo` content fields. A task's location copies the place's members and links it with `place_id`; while the place exists the task shows its current members, after a delete its own copy ("Place deleted").
- The Home Assistant integration (`OpenTodoApp/opentodo-homeassistant`) runs inside Home Assistant and talks to OpenTodo through the HTTP API with one `full` token. OpenTodo never calls Home Assistant except for webhooks the user creates.
- Home Assistant zones are entities `zone.<slug>` with a friendly name, `latitude`, `longitude`, `radius` and `passive`. `zone.home` is the home location from Home Assistant's configuration.

## Decisions

**D1. Home Assistant sends the list; the server never calls Home Assistant.** The alternative was a server-side connection like issue connections: the owner enables it, the user stores Home Assistant's address and a long-lived access token, and a worker polls `GET /api/states` through `internal/outbound`. It was rejected:
- A Home Assistant long-lived token is an administrator's token for the whole home (locks, alarms, cameras). Keeping one on the task server makes a leak of OpenTodo's database a leak of the house.
- Home Assistant usually runs on the local network: the owner would have to allow private targets for outbound requests, and Docker setups often cannot reach it at all (the webhook section of the Home Assistant guide already explains this for the other direction).
- The integration already holds an OpenTodo token, sees zone changes as they happen, and refuses encrypted accounts; a pull would add a second connection, a poll interval and a delay.
- No new outbound target, setting or environment variable (AGENTS.md rule 5).

The cost: nothing happens until the integration (or an automation) sends the list. The docs give an automation that works today.

**D2. `place.managed_by` marks a managed place.** An additive `kString` op field, default `""`, not content (it names no place, and encrypted accounts are refused anyway, D5). `"homeassistant"` is the only value; devices read an unknown value as `""`. The field is written when the place is created or restored from a zone. Data model impact: one new field on an existing entity, nothing renamed.

**D3. The whole list, reconciled into ops.** `PUT /api/v1/places/home-assistant` with `{"zones": [{id, name, lat, lon}]}` (at most 100 zones, unique ids of at most 255 characters, a name of 1 to 200 characters after trimming, both coordinates in range). The server lists the account's places, deleted ones included, and plans:
- a zone whose place does not exist: `name`, `geo` (rounded to 6 decimals like the app), `position` after every live place, `created_at`, `managed_by`;
- a zone whose place exists: only the fields that differ (`name`, `geo`, `managed_by`), plus `deleted_at: null` and a new last `position` when it was deleted;
- a live place with `managed_by = "homeassistant"` whose id is not in the list: `deleted_at`.

The place id is `NameID("place:homeassistant:<user id>", zone id)`, so two lists sent at once, or a retry, write the same places and converge by last-writer-wins like any place edit. At most 100 zones make at most 600 ops, under `MaxOpsPerRequest`, so the plan is one `ApplyStrict` batch: it applies whole or not at all, and `NotifyApplied` wakes the user's devices. The answer is `{created, updated, removed}`. An unchanged list writes nothing, so the integration can send it whenever it likes.

`address` is never written: zones have none, and an address the user cannot edit would only repeat the coordinates.

Offline and convergence: the route is a server write; devices receive the ops on their next sync like any other place change. A device that reordered a zone offline keeps its order (`position` is only written on create or restore).

**D4. A managed place is read-only in the app, except its order.** The Locations page disables Edit and Delete with the reason "Change it in Home Assistant." (a disabled item says why, `action-menus`), and the map does not let its pin drag. Move up and Move down stay: the order is the user's. No badge or extra label in the row: the disabled items say where it comes from, and the row stays like every other location. The location editor offers it like any saved location. The sync layer does not refuse a device's edit of a managed place: a device that does not know the field yet (an old build) can still rename it, and the next list puts Home Assistant's name back.

Interface budget: no new row, chrome, property, scroll region, sidebar destination or shortcut; one disabled reason in an existing menu.

**D5. Refusals.** Signed in (a session or a `full` or `admin` token); `read` and `agent` tokens get 403 `insufficient_scope` from the auth middleware like every write. An encrypted account gets 409 `encryption_enabled`: the server cannot write plaintext names for it. An invalid list gets 400 `invalid_input` naming the zone and writes nothing. Not on the demo deny list: it writes at most 100 of the caller's own places, like the app can.

## Risks

- A user who deletes a zone in Home Assistant and expects the tasks to lose it: the tasks keep their copy, as the issue asks and as deleting any place does.
- An old device edits a zone: corrected by the next list (D4).
- An account imported from an export gets the places with their `managed_by`; the next list from Home Assistant creates the zones under the new account's ids and deletes the imported copies, since they carry `managed_by` and are not in the list.

No dependency; no effect on image size or memory.
