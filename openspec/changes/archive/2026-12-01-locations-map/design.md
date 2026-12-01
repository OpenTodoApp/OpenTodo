# Design

## Context

`PlacesView` lists the places (`place` entity: name, address, geo, position) in a 42 rem form column. When maps are on, a 224 px `LocationMap` with every pin sits above the list. `LocationMap` lazy-loads `MapView` (MapLibre GL, its own chunk), so a screen without a map never downloads it. Every style, tile, font and sprite comes from the server's map proxy (`internal/maps`); address search and reverse search are `/api/v1/maps/search` and `/api/v1/maps/reverse`. Maps are on only when the server's switch, the user's switch and the workspace's Locations feature all are (`useMapsOn`). Location reminders (`arrive`, `leave`) carry `radius_m` and follow the task's location; a task linked to a place follows the place's pin.

## Decisions

### D1. Two panes from 64 rem, the stacked page below

When the viewport is at least 64 rem wide, maps are on, the browser has WebGL, the device is online and the style has not failed, the page is a `full` page that fills the content surface: a 20 rem list column scrolls on its own, and the map fills the rest. Otherwise the page is the form-width column it is today, with the map strip on top (when maps are on and there is a pin). If the map fails while it is open (style unavailable), the page falls back to the column at once.

Rejected: a container query on the content surface. The selection behaviour (D2) depends on whether a map is beside the list, so the component needs to know the layout, and the shell's widths already follow viewport queries. Rejected: a map on the phone under `web/src/phone`. Another workstream owns it, and a full-height map on a phone fights the page's scroll.

Interface budget: one row of chrome (the page header) above the list's first item, two scroll regions (the list column and the map), no new task property, no sidebar change and no shortcut.

### D2. Selection, and how a row opens its tasks

In the two-pane layout a row's main button selects the place instead of navigating: the row takes the selected-row surface, and the map eases to the pin (with no animation under reduced motion) at street level, or at least the current zoom. The open-task count at the end of the row is its own button and opens the location's task list. Clicking a pin selects its row and scrolls it into view. Clicking the map elsewhere, or Escape, clears the selection (see D3). In the stacked layout there is nothing to select on, so the whole row opens the task list as today.

Rejected: hovering a row to highlight its pin, with clicks still navigating. Hover doesn't exist on touch or for the keyboard, and an off-screen pin would show nothing. Rejected: a "Show on map" icon button in every row. It adds a control per row for something a click on the row can do.

### D3. Adding from the map

While no place is selected, a click on the map where there is no pin (MapLibre's click, which does not fire after a pan) puts a draft pin there in a quieter tone. While one is selected, that click only clears the selection, as a click on empty space does in a maps app, so deselecting never opens a form. It opens the new-location form at the top of the list with the coordinates filled in. While maps are on and the device is online, a reverse search (`/api/v1/maps/reverse`, through the server) fills the address and, when the result is a named place (a café, a station) rather than a street address, the name, but never over text the user has typed. A street address as the name would only repeat the address line, so the name stays empty for the user to choose. The reverse search is sent once per clicked point; typed coordinates move the draft pin but are never looked up. Another click moves the draft. Cancel removes it and nothing is written; **Add location** writes the place as before. A keyboard user gets the same form from **New location** and types the coordinates.

Rejected: every click on empty map adds, also while a place is selected. Deselecting would open a form the user then has to cancel. Rejected: right-click or long-press to add. Neither is discoverable, and a long-press conflicts with panning on touch.

### D4. Moving a pin, and Edit

The selected pin is draggable. Dropping it writes the place's `geo` (one op, rounded to 6 decimals). The address is kept: a moved pin may still be the same address (the building's other door), and overwriting a typed address without asking would lose data. Linked tasks and their location reminders follow the pin, as they already do. Only the selected pin drags, so panning across other pins never moves them. **Edit…** in the row menu replaces **Rename…** and opens the same form as New location, filled with the name, address and coordinates. It is the way to move a pin without dragging (WCAG 2.2 2.5.7) and the only way to change an address. A field is written only when it changes: one op per field, as `updatePlace` does. Clearing the coordinates writes `geo: null`.

Rejected: reverse-searching after a drag and replacing the address. It sends another request, and it can silently overwrite the user's own text.

### D5. Reminder circles

For every reminder that is `arrive` or `leave`, not deleted and not dismissed, on an open task whose location links to a place with coordinates, the map draws a circle of `radius_m` around that place: a 64-point GeoJSON polygon filled in the accent colour at low opacity with an accent outline. Several reminders with the same radius draw one circle. The circles are read live, so a new or dismissed reminder shows at once, offline too. MapLibre's paint properties don't read `oklch()`, so the accent token is resolved to sRGB through a 1 px canvas.

Rejected: dragging a circle's edge to change the radius. The radius belongs to each reminder, and one place can have several with different radii. The reminder editor already has the presets and the slider.

### D6. A dark map without a second style

In dark mode (the `dark` variant: the system preference or `data-theme="dark"`), the map's canvas is drawn through `invert(1) hue-rotate(180deg)` with a slight brightness and contrast reduction. Land turns dark, labels turn light, water stays blue and parks stay green. The pins and the attribution are DOM elements and keep their own colours; the circles are on the canvas and come out as a lighter accent, which reads well on the dark land. The task panel's preview and the location editor's map get the same treatment.

Rejected: a dark style URL. The owner configures one style, and a second would mean a new setting and another provider request.

### D7. Privacy and failure

Nothing changes in what reaches a provider: the map loads only where it did (the Locations page with maps on), through the proxy. The new requests are a reverse search when the user clicks the map to add a place, and the tiles of the area they pan to. With maps off for the server or the user, the page renders no map and makes no request to a map route (scenario "Maps off"). Offline, the page doesn't mount the map, so no broken tiles show. A device that goes offline while the map is open keeps the tiles it has, and reverse search is skipped.

### D8. Follow-ups from the review of pull request 2418

- **Framing (D2).** Pins with ids frame the map once, the first time there are any. Adding, deleting or dragging a place never jumps the view back. After **Add location** the new place is selected, and the map eases to its pin as soon as the live list holds it. Pins without ids (the task panel's preview, the editor, the assistant) still reframe when they move. Rejected: refitting on every change of the set or of the circles, which threw away the user's pan and zoom.
- **Escape and adding (D2, D3).** Escape cancels an open form first (the form handles it, with the input-method guard), and otherwise clears the selection. Selecting a row or a pin ends adding.
- **Filled fields (D3).** The form remembers which fields the lookup filled. A new point clears those, but not typed ones, before its own lookup, so a failed or offline lookup never leaves another point's address.
- **Roads (D3).** Photon names a road without a street part, so the address used to be only the city and the road's name went into Name. The server's map proxy now puts a road's name (`osm_key` `highway`) at the start of the address (`internal/maps` `address`), and the client's rule leaves Name empty for a result whose address starts with its name. Rejected: a `kind` field on the result. The address fix is smaller, and a road's address is better for every caller too.
- **Edit (D4).** The form keeps the name, address and coordinates it opened with and writes only the fields that differ from those. A drag or a rename synced while the form is open is no longer written back.
- **Dark circles and attribution (D6).** MapView reads the canvas's computed `filter` and draws the circles in the colour that the filter turns into the accent. Each filter function is an affine map of the sRGB channels, and their composition is inverted (`mapColour.ts`). Saturation is kept at 0.6 so the emerald accent is reachable; a more saturated accent comes out as the nearest colour the filter can make. In dark mode the "i" button of the attribution is drawn on the popover surface.
- **Layout (D1).** The split map runs to the content surface's end and bottom edges, which clip it, with no border box. The form has no helper lines; the coordinates field keeps an example as its placeholder.

### Data model

No change: places, task locations and reminders keep their fields; every write is an existing op (`place.name`, `address`, `geo`, `position`, `deleted_at`). Moving a pin is one `geo` op, which converges by last writer wins like any place edit. No dependency is added; MapLibre was already in its lazy chunk, so the first-load bundle doesn't change.
