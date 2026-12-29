# Design

## D1. Where it happens

`internal/agenttools` plans every assistant write (MCP, agent REST, in-app assistant). After the planning fields are read, `locate` looks at the planned `location`: no coordinates, no `place_id`, an address. The search goes through a `Geocoder` the HTTP server wires in (`internal/httpapi/agent_locate.go`) over `maps.Service.Search`, so the owner's provider choice, the server switch, the demo default and the outbound rules of the map proxy apply unchanged, and each search counts against the same per-account `maps.search` limit (30 per minute) as the app's search. The local `ot mcp` server has no geocoder and keeps addresses as written.

## D2. Saved locations

Matching a saved location is pure planning (`snapshot.savedPlaceFor`): an exact address match after folding case and spaces, or a name match when no address is written, and only when exactly one saved location matches. A written address is never replaced by a saved location's other address. It runs before the search, so "Gym" never leaves the server.

## D3. Choosing a result

The search asks for one result, ranked near the user's first saved location with a point, rounded to about a kilometre as in the app. It is used only when every run of 4 or more digits in the written address appears in the found address: a postcode, or a US-style house number. An address without such numbers is trusted to the search. A name alone is never searched: "Grandma's" has no meaning to a geocoder. The written name and address are kept, as the person or the invitation wrote them; only the point is added, and the name when none was given.

## D4. Failure and limits

Searches run after the whole call is checked, so a refused call sends nothing. One 6-second budget for all of a call's searches, at most 5 searches per call; anything else keeps the location as written and the write goes on. The result tells the assistant `found: false` so it can ask or send coordinates.

## D5. Replays

The agent REST routes plan a keyed create twice (replay check, then the write). The replay check plans with `WithoutLookups` and compares `location` with `SameWrittenLocation`: the stored value matches when it is the written one, or the written one plus a point. So a retry matches whatever the search answered the first time, and costs no search. The geocoder also keeps answers in memory, keyed by account, address and bias point (10 minutes, failures 1 minute, at most 512 entries, dropped together), and counts a search against the person's limit only while maps are on for the server. Nothing is written to disk.

The in-app assistant plans its proposals, so an address is looked up when it is proposed, before the person applies it; the guide says so.

## D6. Saved for reuse

After the searches, `savePlaces` gives every planned task location without `place_id` one: a live saved location with the same address (case and spacing aside); without an address, the same name; or the nearest point within 50 m that has the same name or the same house numbers, so a neighbour is never taken for it; else a new `place` (name as written, or the address's first line; the address; the point or none; position and created_at now), created once per place in the call (and in a turn or batch: the snapshot overlay carries planned places) and planned in the same change set, so the task and its place are written together and `undo_write` trashes the place with the task, unless a task outside that write links it by then. The call's `changed` count and limits count the tasks only. Routines (automations, not assistants) do not save places. A keyed create derives the place id from its request id, and the replay check, planning without lookups, accepts the linked `place_id`. Places are personal and belong to no workspace, so a token limited to workspaces does not create them, and an encrypted account writes no plaintext place. In the in-app assistant the place shows in the proposal as "New saved location: …".

The cost is that one-off places (a parcel shop for one return) fill Saved locations. The maintainer asked for every place; the list's menu deletes one, and the linked tasks keep their address.

## Data model

None: the location value `{name, address, lat, lon, place_id}` already exists.

## Size and memory

No dependency; the cache holds at most 512 small entries.
