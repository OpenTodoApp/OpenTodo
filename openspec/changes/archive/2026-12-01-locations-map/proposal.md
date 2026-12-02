# Proposal

## Why

The Locations page is a narrow column: a 224 px map strip above the list, with half of a computer's screen left empty (GitHub issue 2397). The map and the list don't respond to each other. A location can only be added by typing coordinates. A pin can't be moved from the page, its address and coordinates can't be edited after it is created, and location reminders don't show anywhere. The owner asked for a map where people see their saved locations, add one by clicking, and select one in the list to see it on the map.

## What Changes

- On a wide screen (64 rem and up) with maps on, the Locations page puts the list beside a map that fills the rest of the content surface.
- Selecting a row (a click, or Enter on it) shows its pin on the map: the map moves to it and the pin grows. Clicking a pin selects its row. The open-task count in the row opens the location's task list.
- With nothing selected, clicking an empty spot on the map drops a draft pin and opens the new-location form with those coordinates. With maps on and a connection, the nearest address (and its name, when it has one) fills the form.
- The selected pin can be dragged to a new spot, which writes the place's `geo` as one op. **Edit…** replaces **Rename…** in the row menu and edits the name, address and coordinates in one form. That form is also how to move a pin without dragging.
- Each armed arrive or leave reminder on an open task linked to a place draws its radius as a circle around the pin.
- In dark mode the map is drawn dark. The canvas is filtered, so no second style is requested.
- The empty state is cut to its title and one short line.
- Narrow screens and phones keep the list with the map strip above it, as today. With maps off, no WebGL, the map style unavailable or the device offline, every screen shows the list alone and makes no map request.

Out of scope: editing a reminder's radius on the map (the radius belongs to the reminder, not the place), address search on the Locations page, clustering, a map on the phone's own screens under `web/src/phone`, and sharing places. This advances the ROADMAP's task locations work.

No new field, no op schema change, no new route, no new environment variable, no new dependency. Not **BREAKING**.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-locations`: the Places page gains the wide two-pane layout, list and map selection, adding from the map, moving a pin and reminder circles; Edit replaces Rename.

## Impact

- `web/src/app/locations/PlacesView.tsx`, `MapView.tsx`, `LocationMap.tsx`; `web/src/lib/locations.ts` (live location reminders); `web/src/index.css` (dark map).
- Catalogs: new strings for Edit and the map, in every language.
- Docs: `docs/locations-and-places.md` and its screenshots.
- Phone: no file under `web/src/phone` changes. Below 64 rem the page is the same stacked layout as today; the phone shell renders it unchanged.
