# Proposal

## Why

The maintainer asked an assistant connected over MCP to add a party with its place. The task got the place's name and street address as text, but no point: it is missing from the Locations map, Nearby and location reminders, unlike a place set in the app, where picking an address from the search fills the coordinates. Models do not know coordinates, and the tools give them no way to find them. "I want every AI integration to use the geolocation to turn addresses into points that show on the map."

## What Changes

- **Saved locations first.** A location an assistant writes without coordinates or `place_id`, whose address (or, when no address is written, whose name) is exactly, case and spacing aside, that of one of the user's saved locations links that saved location, as if `place_id` had been sent.
- **Addresses get their point.** Otherwise, a location with an `address` and no coordinates is looked up through the server's own address search (Photon, or Geoapify with the owner's key), the same provider, switches and per-account limit as the location editor. The first result's point is stored with the name and address as written; a missing name takes the result's.
- **No wrong pin.** A name alone is never searched. A result whose address lacks any 4-or-more-digit number written in the address (a postcode, a long house number) is not used. Nothing found, a refused or slow search (6 s for the whole call) or a spent limit leave the location as written, and the task is still written.
- **Saved for reuse.** A location the assistant writes that links no saved location becomes one and the task links it, as the app's **Save for reuse** does: a saved location with the same address, or with a point within 50 m (the same place written another way), is linked instead, and one call creates each place once. Coordinates alone (no name to save under), an encrypted account and a token limited to workspaces keep the location on the task only. The maintainer: a place an assistant set but did not save "is wrong".
- **The assistant is told.** `create_tasks` and `update_tasks` results carry `locations: [{item, found, address?, lat?, lon?}]` for each searched address, so the assistant can say where it put the task or correct it with `lat` and `lon`.
- **Privacy.** Nothing is searched when maps are off for the server or for the person, for an end-to-end encrypted account (its locations are ciphertext and refused in plain anyway), or beyond 5 addresses per call. The address leaves the server only to the configured search service, never logged; searches run only once the whole call is valid, and a keyed REST create's replay check searches nothing and accepts the point the first write found.

It applies to every way an assistant writes: MCP, agent accounts' REST routes and the in-app assistant, which share the tool registry.

Not **BREAKING**: no new op field, entity, route, variable or dependency; tool results gain an optional `locations` array.

Out of scope: a tool to list several candidates for the assistant to choose from; searching names of places (a café by name); geocoding locations written by CalDAV, imports, quick add or automations; filling points of tasks already written.

Roadmap: none (an enhancement of task locations).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-locations`: added requirement "Locations written by assistants".
