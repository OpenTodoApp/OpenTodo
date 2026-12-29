# task-locations Specification

## Purpose
Lets a task say where it happens, lets a user keep the places they use often, and shows them on maps built on OpenStreetMap that the owner and each user can turn off, without exposing the viewer to the map provider.

## Requirements

### Requirement: Task location
A task SHALL have an optional `location`, one value `{name?, address?, lat?, lon?, place_id?}`, defaulting to none. It SHALL be stored, synced and converge by last-writer-wins as one whole value, like `due`: two devices that set it concurrently end with one of the two locations on every device, never a mix of members. It SHALL be set, changed and removed offline and survive edits to any other field. A location with a `place_id` SHALL show the place's current name, address and position while the place exists, and its own members otherwise.

#### Scenario: Default on creation
- **WHEN** a task is created with only a title
- **THEN** it has no location, and its export and API representation carry `location: null`

#### Scenario: Concurrent locations converge whole
- **WHEN** one offline device sets `{name: "Post office", lat: 45.46, lon: 9.19}` and another sets `{address: "Via Roma 1, Torino"}` on the same task, and both sync
- **THEN** every device shows the same one of the two locations, with all of its members from the same write

#### Scenario: Location survives other edits
- **WHEN** a task with a location is retitled on another device while this one is offline and gets a new due date here, then both sync
- **THEN** the task keeps its location and has the new title and the new date on every device

#### Scenario: Linked place follows the place
- **WHEN** a task's location is the place "Gym" and the user later moves the place's pin and renames it "Gym (new)"
- **THEN** the task shows "Gym (new)" at the new position on every device after sync, without a write to the task

#### Scenario: Place deleted
- **WHEN** a place linked from a task is deleted
- **THEN** the task keeps showing the name, address and position stored in its own location, and choosing "Unlink" or another place is possible

### Requirement: Location validation
The sync and API write paths SHALL accept a location only when it has at least one of `name`, `address` or a coordinate pair; `lat` is a number from -90 to 90 and `lon` from -180 to 180, both present or both absent; `name` is at most 200 and `address` at most 500 characters; `place_id` is an id; and no other member is present. An encrypted account's ciphertext string SHALL be accepted in place of the object, bounded only by the value limit. Anything else SHALL be refused as invalid and change nothing.

#### Scenario: Half a coordinate
- **WHEN** a client submits `location: {lat: 45.46}`
- **THEN** the write is rejected as invalid and the task's location is unchanged

#### Scenario: Out of range
- **WHEN** a client submits `location: {lat: 91, lon: 9}`
- **THEN** the write is rejected as invalid

#### Scenario: Empty or unknown member
- **WHEN** a client submits `location: {}` or `location: {name: "Home", zoom: 12}`
- **THEN** the write is rejected as invalid

#### Scenario: Cleared
- **WHEN** a client submits `location: null`
- **THEN** the location is removed and the task's other fields are untouched

### Requirement: Setting a location
The task panel SHALL show the location on its Where line and open an editor that offers: keeping the text typed as a name (even when it is not an address and search finds nothing), searching an address (as the user types, when maps are on), typing coordinates (`45.4642, 9.1900`), picking a point on a map (when maps are on), "Use my location" (the browser's position, after the browser's own permission prompt), choosing a saved place, "Save for reuse", and Clear. The typed name SHALL be the first choice, so confirming it keeps that name and does not wait for search. A chosen search result or map point SHALL fill the name and address from the provider's reverse search when maps are on. Every choice SHALL apply locally at once as one undoable edit. With a coordinate pair, the panel SHALL show a small map with a pin under the facet lines when maps are on, and an "Open in maps" link in every case. A name with no coordinates SHALL show on the Where line with no map and no "Open in maps".

#### Scenario: A name that is not on the map
- **WHEN** the user opens the location editor, types "Garage" and chooses Use "Garage"
- **THEN** the task's location is the name Garage with no address and no coordinates, the Where line shows Garage, and no map is shown

#### Scenario: Search an address
- **WHEN** the user opens the location editor, types "Piazza del Duomo Milano" and picks the first result
- **THEN** the task's location has the result's name, address and coordinates, the Where line shows the name, and a small map with a pin appears in the panel

#### Scenario: Current position
- **WHEN** the user chooses "Use my location" and allows the browser's prompt
- **THEN** the location gets the device's coordinates and, with maps on, the nearest address as its address

#### Scenario: Permission refused
- **WHEN** the user chooses "Use my location" and refuses the browser's prompt
- **THEN** the editor says the browser did not share the position and nothing is written

#### Scenario: Offline
- **WHEN** the device is offline and the user types coordinates or chooses a saved place
- **THEN** the location is set at once and syncs later, while address search says it needs a connection

#### Scenario: Open in maps
- **WHEN** a task has a location with coordinates and the user activates "Open in maps"
- **THEN** a phone opens its maps app through a `geo:` link and a computer opens the position on openstreetmap.org in a new tab, both as a navigation the user chose

### Requirement: Places
A user SHALL be able to keep places: a `place` entity with `name` (required, at most 200 characters), `address` (at most 500), a coordinate pair stored as one `geo` value, `position`, `created_at` and `deleted_at`, private to the user. Places SHALL be created, edited, reordered and deleted offline as operations, converge per field by last-writer-wins, be deleted as tombstones, and be included in the export and restored by importing it. A place SHALL be created from the Locations page or with "Save for reuse" in a task's location editor.

#### Scenario: Save as a place
- **WHEN** a task's location is a searched address and the user chooses "Save for reuse" and names it "Mum's"
- **THEN** a place "Mum's" with that address and position exists on every device after sync, and the task's location links to it

#### Scenario: Concurrent edits to a place
- **WHEN** one device renames a place offline while another moves its pin, and both sync
- **THEN** the place has the new name and the new position on every device

#### Scenario: Export round trip
- **WHEN** the user exports and imports the export into a fresh account
- **THEN** the places and the tasks' links to them are restored

### Requirement: Places page
A Locations page SHALL list the user's places (shown as saved locations) in their order, each with its address and its number of open tasks, with a map showing every place that has coordinates when maps are on. Opening a place SHALL list its open tasks like any task list. The page SHALL be reachable at its own address, from the command palette, and from the sidebar's More group in every "How you work" mode; it SHALL never become a primary destination unless the user promotes it. A row's menu SHALL offer Edit (name, address and coordinates in one form, writing one operation per field the user changed since the form opened, so a change made meanwhile on this or another device is kept), Move up, Move down and Delete. Every edit SHALL work offline and converge per field like any place edit.

#### Scenario: Open a place
- **WHEN** the user opens Locations and selects "Office"
- **THEN** the open tasks whose location links to "Office" are listed, and they can be completed, opened and reordered like in any list

#### Scenario: Sidebar budget kept
- **WHEN** a user in Companion mode opens the sidebar
- **THEN** Locations is in the More group, and the primary destinations are unchanged

#### Scenario: Maps off
- **WHEN** maps are off for the user and they open Locations
- **THEN** the page lists the places with their addresses and counts, and shows no map and no request to a map route

#### Scenario: Edit a place offline
- **WHEN** the user, offline, edits "Gym" and changes its address and coordinates, then reconnects
- **THEN** the place has the new address and coordinates on every device after sync, its name is unchanged, and the tasks linked to it show the new address

### Requirement: Map proxy
The server SHALL serve maps through its own routes for the map style, tiles, fonts, sprites, address search and reverse search, each fetching from the configured provider, caching tiles on disk under the data directory within a size cap, sending an identifying User-Agent, and forwarding no cookie, account information or client address. Every map route SHALL require a signed-in session or a full token, SHALL be on the demo deny list, and SHALL answer 404 `maps_disabled` when maps are off for the server. Search SHALL be rate limited per user. The map SHALL show the provider's attribution. On a self-hosted server only the hosts of the configured style and search URLs MAY be on a private network; every other address, including tile, font and sprite addresses named by the provider's style and redirect targets, SHALL pass the outbound deny list. On a hosted tenant the map proxy SHALL reach no private network address. Link-local and cloud metadata addresses SHALL never be reached.

#### Scenario: Signed-out request
- **WHEN** a request without credentials asks for a map tile
- **THEN** the response is 401 `unauthorized` and nothing is fetched from the provider

#### Scenario: Maps turned off by the owner
- **WHEN** the owner has turned maps off and a signed-in user's device asks for the style or a search
- **THEN** the response is 404 `maps_disabled`, and no request leaves the server

#### Scenario: Provider unreachable
- **WHEN** the tile provider does not answer within the timeout
- **THEN** the route answers 502 `maps_unavailable`, the panel shows the location without a map and keeps "Open in maps", and a tile already in the cache is still served

#### Scenario: Viewer's address hidden
- **WHEN** a user's browser loads a map and the provider's incoming request is inspected
- **THEN** it comes from the OpenTodo server's address, carries the server's User-Agent, and carries no cookie, token or user address

#### Scenario: Search rate limit
- **WHEN** one user sends more searches per minute than the limit
- **THEN** further searches answer 429 `rate_limited` until the minute passes, and other users are unaffected

#### Scenario: Local provider, foreign local address in its style
- **WHEN** the owner's style URL is on the local network and the style names tiles on another local host
- **THEN** the style and search work, and a tile request answers 502 `maps_unavailable` without connecting to the other host

#### Scenario: Hosted tenant
- **WHEN** a hosted tenant's owner sets a provider on a private network address and a user loads the map
- **THEN** the route answers 502 `maps_unavailable` and no connection is made to that address

### Requirement: Map switches
Maps SHALL be on by default for the server, with OpenStreetMap-based providers (OpenFreeMap for tiles, Photon for search). The owner SHALL be able to turn maps off for the server or set other tile and search providers in Settings → Server → Maps, each overridable by the optional `OPENTODO_MAPS` (`on` or `off`), `OPENTODO_MAPS_TILES_URL` and `OPENTODO_MAPS_GEOCODER_URL` variables, shown read-only in Settings when set; an invalid value SHALL stop startup with a message naming the variable. Each user SHALL be able to turn maps off for themselves in Settings → General, synced as an additive preference. A demo instance SHALL have maps off unless `OPENTODO_MAPS=on` is set. With maps off for the server or the user, the app SHALL make no request to any map route.

#### Scenario: Fresh server
- **WHEN** a new server starts without any map variable
- **THEN** maps are on, the Server page names OpenFreeMap and Photon as the providers, and no setting is required

#### Scenario: User turns maps off
- **WHEN** a user turns maps off in Settings → General on one device
- **THEN** after sync none of their devices shows a map or offers address search, and their locations keep working with coordinates and "Open in maps"

#### Scenario: Invalid variable
- **WHEN** the server starts with `OPENTODO_MAPS=sometimes`
- **THEN** the process exits non-zero with a message naming `OPENTODO_MAPS`

#### Scenario: Demo instance
- **WHEN** a demo instance starts without `OPENTODO_MAPS`
- **THEN** maps are off and the location editor offers coordinates, current position and places only

### Requirement: Map privacy is stated
The location editor's search field SHALL say, in one line, that what is typed there is sent to the map provider through this server. The user guide and the self-hosting guide SHALL name the default providers, what reaches them (the search text, the tile coordinates of the area being viewed), what never does (accounts, task content, the viewer's address), and how to turn maps off.

#### Scenario: Before the first search
- **WHEN** the user opens the location editor with maps on
- **THEN** the line under the search field names the provider and says the search text is sent to it through this server

### Requirement: Locations map
On a screen at least 64 rem wide, with maps on, a browser that can draw a map and a connection, the Locations page SHALL show the list beside a map that fills the rest of the page; otherwise it SHALL show the list alone, with the map strip above it only when maps are on and a place has coordinates. In the two-pane layout:
- The map SHALL frame the places once, when it opens; adding, deleting or moving a place SHALL not reframe it.
- Selecting a row SHALL show its place on the map and mark its pin, and clicking a pin SHALL select its row; selecting SHALL end adding. The row's open-task count SHALL open the place's task list. Escape SHALL cancel an open new-location form, and otherwise clear the selection; a click on the map away from the pins SHALL clear the selection.
- With nothing selected, a click on the map SHALL open the new-location form with those coordinates and a draft pin; with maps on and a connection, the nearest address SHALL fill the address and, for a named place that is not a street, the name, through the server's reverse search, never over what the user typed. A new click SHALL first clear what the previous point filled. Cancel SHALL write nothing; Add location SHALL select the new place.
- The selected pin SHALL be draggable, and dropping it SHALL write only the place's coordinates; Edit SHALL offer the same change without dragging.
- Every armed arrive or leave reminder on an open task linked to a place with coordinates SHALL be drawn as a circle of its radius around the place, following reminders and tasks live.
- In dark mode the map SHALL be drawn dark without requesting another style.

If the map cannot be shown (no WebGL, the style unavailable, offline at load), the page SHALL show the list alone and keep every action except adding from the map.

#### Scenario: Select in the list
- **WHEN** the user on a 1280 px screen selects "Office" in the list
- **THEN** the map moves to Office's pin and marks it, and the list does not navigate away

#### Scenario: Select on the map
- **WHEN** the user clicks the "Gym" pin
- **THEN** the "Gym" row is selected and scrolled into view

#### Scenario: Add from the map
- **WHEN** the user clicks an empty spot on the map with nothing selected
- **THEN** the new-location form opens with that spot's coordinates and nearest address, and choosing Add location creates the place there

#### Scenario: A second click
- **WHEN** the user clicks a café, then clicks a spot the reverse search finds nothing for
- **THEN** the form shows the second spot's coordinates with an empty name and address

#### Scenario: Edit while the pin moves
- **WHEN** the user opens Edit on "Office", drags its pin, then saves without changing a field
- **THEN** nothing is written and Office keeps the dragged position

#### Scenario: Add from the map offline
- **WHEN** the device goes offline after the map loaded and the user clicks the map
- **THEN** the form opens with the coordinates only, and no reverse search is sent

#### Scenario: Move a pin
- **WHEN** the user drags the selected "Office" pin to another street
- **THEN** one change of Office's coordinates is written, its address is unchanged, and its linked tasks and their location reminders follow the new pin

#### Scenario: Reminder circles
- **WHEN** an open task linked to "Post office" has an arrive reminder of 150 m
- **THEN** a 150 m circle is drawn around the Post office pin, and it disappears once the reminder is dismissed or the task completed

#### Scenario: Narrow screen
- **WHEN** the user opens Locations at 390 px with maps on
- **THEN** the list is shown with the map strip above it, and selecting a row opens its task list

#### Scenario: Map unavailable
- **WHEN** the map style answers 502 `maps_unavailable` on a wide screen
- **THEN** the page shows the list alone, with New location, Edit and the counts working

### Requirement: Open in maps on an iPhone or iPad
On an iPhone or iPad, in the iOS app or a browser, **Open in maps** SHALL open an `https://maps.apple.com/` address for the place, which opens the Maps app, instead of a `geo:` link, which neither handles. Other phones keep the `geo:` link and computers OpenStreetMap.

#### Scenario: Tap Open in maps in the iOS app
- **WHEN** the person taps Open in maps on a task with a place in the iOS app
- **THEN** the Maps app opens on that place

### Requirement: Nearby list
The Nearby list SHALL show the open, listed tasks not assigned to someone else whose location has coordinates readable here (the linked saved location's while it exists, else the task's own) within a radius of the device, grouped by saved location or point under its name and straight-line distance, nearest first. The radius SHALL be 500 m, 2 km (default) or 5 km, kept on the device. Rows SHALL be ordinary task rows.

#### Scenario: Errands around
- **WHEN** the person is 200 m from the saved location "Sport Center", which two open tasks link to, and 1 km from a task with its own coordinates, and the radius is 2 km
- **THEN** "Sport Center · 200 m" is listed first with both tasks, then the other task's location with 1 km

#### Scenario: Nothing near
- **WHEN** no open task's location is within 2 km
- **THEN** the screen says "Nothing within 2 km." and offers to widen to 5 km, which this device then keeps

#### Scenario: A saved location moves
- **WHEN** the person drags the pin of a saved location 30 km away
- **THEN** its tasks leave the Nearby list, as their location follows the saved location

#### Scenario: Offline
- **WHEN** the device is offline and the person opens Nearby
- **THEN** the list is worked out from the tasks and locations on the device, and no request is made

### Requirement: Nearby position
The position SHALL be read only on the device: on "Use my position", at once when already allowed, and on "Update position" or on coming back to the screen. It SHALL be kept in memory only, never in synced data, storage or a request. Nearby SHALL send no notification.

#### Scenario: First use
- **WHEN** the person opens Nearby for the first time
- **THEN** the screen says what it shows and offers "Use my position", and the position is not read until they tap it

#### Scenario: Position refused
- **WHEN** the person refuses the position
- **THEN** the screen says the position was not shared and offers to try again, and the rest of the app is unchanged

#### Scenario: Position stays on the device
- **WHEN** the person uses Nearby with their position
- **THEN** no request to the server carries the position, and nothing synced changes

### Requirement: Nearby placement
Nearby SHALL be at `/nearby`, in the command palette, in the sidebar's More group right after Locations (never primary), and one of the places the phone's tab bar can hold. It SHALL be on while the workspace's Locations feature is on.

#### Scenario: In the tab bar
- **WHEN** the person puts Nearby in the tab bar's third place in Settings → Appearance → Layout
- **THEN** the bar shows Nearby there on the web and in the native apps, and a tap opens it

#### Scenario: Locations off
- **WHEN** the workspace has Locations turned off
- **THEN** Nearby is in neither the More group nor the palette, and `/nearby` shows the feature's off state

### Requirement: Open in maps destination
Settings → Features → Maps SHALL offer "Open in maps" with Automatic, OpenStreetMap, Google Maps, Apple Maps and Custom, kept on the device and never synced. Automatic SHALL keep the behaviour of "Setting a location" and "Open in maps on an iPhone or iPad". A provider SHALL open its own https address for the coordinates on every device. Custom SHALL take a link with `{lat}` and `{lon}` and use it only when it is an `https://` address with a host and both placeholders; otherwise "Open in maps" SHALL behave as Automatic.

#### Scenario: Google Maps on a computer
- **WHEN** the person picks Google Maps on a computer and opens a task's location with coordinates 45.4642, 9.19
- **THEN** "Open in maps" opens `https://www.google.com/maps/search/?api=1&query=45.4642,9.19`

#### Scenario: A custom link
- **WHEN** the person picks Custom and enters `https://yandex.com/maps/?pt={lon},{lat}&z=16`
- **THEN** "Open in maps" opens that link with the place's longitude and latitude in it

#### Scenario: A link that is not https
- **WHEN** the custom link is `javascript:alert({lat},{lon})` or lacks `{lon}`
- **THEN** "Open in maps" behaves as Automatic

### Requirement: Address lookup in the location form
With maps on and a connection, the Address field of the Locations page's New location and Edit form SHALL look the address up once at least 3 characters are typed and typing pauses, and list the results under the field as a combobox (arrows move, Enter picks, Escape closes). Picking a result SHALL fill the address and the coordinates, and the name when the user has not typed one, without a reverse search; on the wide page the draft pin SHALL move there. Text typed without picking SHALL be kept as the address, as before. With maps off or offline the field SHALL look nothing up and send no request to a map route. Saving writes the place as any place edit: offline as operations, converging per field.

#### Scenario: Pick a found address
- **WHEN** the user, with maps on, opens New location, types "via roma 10 tor" in Address and picks "Via Roma 10, 10121 Torino, Italia"
- **THEN** Name reads "Via Roma 10", Address that line and Coordinates its point, and Add location saves a place with that point on every device after sync

#### Scenario: Maps off
- **WHEN** maps are off for the user and they type in Address
- **THEN** nothing is looked up and no request goes to a map route

### Requirement: Address search near the user
An address search, in the location form and in a task's location editor, SHALL send an optional point its results should be near: the device's position only when the user has already allowed it (typing never asks for it), otherwise the first saved location with coordinates, otherwise none. The point SHALL be rounded to two decimals on the device and again on the server before it reaches the search service. A malformed point SHALL be ignored.

#### Scenario: Near the first saved location
- **WHEN** a user who has not shared their position, with a saved location in Turin, searches "via roma 10"
- **THEN** the search service receives the point 45.07, 7.68 and no finer one, and results in Turin rank first

#### Scenario: Signed out
- **WHEN** a request without credentials searches with a point
- **THEN** the response is 401 `unauthorized` and nothing reaches the search service

### Requirement: Address search with an API key
The owner SHALL be able to choose the address search service in Settings → Server → Maps: Photon (free, the default) or Geoapify with the owner's API key. A new key SHALL be tried with one search and refused, not stored, when Geoapify rejects it; it SHALL be stored in the server's secrets file, never returned by any route or written to logs, backups or the audit log (which records only that it was set or removed), and removable. Geoapify SHALL answer searches and reverse searches only while a key is stored; otherwise Photon answers. Found addresses SHALL credit OpenStreetMap ("© OpenStreetMap contributors", linking to its copyright page), whose data every search service here returns, whichever service answers; while Geoapify answers, they SHALL also credit it ("Powered by Geoapify"). Only the owner SHALL change the choice or the key, and not on a demo instance.

#### Scenario: Owner adds a key
- **WHEN** the owner chooses Geoapify, pastes a key Geoapify accepts and saves
- **THEN** the card says a key is saved without showing it, and address searches by every user come from Geoapify with "© OpenStreetMap contributors · Powered by Geoapify" under the results

#### Scenario: Wrong key
- **WHEN** the owner saves a key Geoapify rejects
- **THEN** the save answers 400 `invalid_input`, no key is stored and Photon keeps answering

#### Scenario: Member tries to set a key
- **WHEN** a member sends a key to the maps setting
- **THEN** the response is 403 and nothing is stored

#### Scenario: Key removed
- **WHEN** the owner chooses Remove the key
- **THEN** the key is deleted and Photon answers the next search, its results credited to OpenStreetMap only

### Requirement: Locations written by assistants
A location an assistant writes through `create_tasks` or `update_tasks` (MCP, agent REST routes or the in-app assistant) without coordinates and without `place_id` SHALL link the user's saved location whose address is the one written, or whose name is when no address is written, ignoring case and spacing, when exactly one matches. Otherwise, when it has an address, the server SHALL look the address up through its own address search, with the provider, switches and per-account limit of the location editor's search, and store the first result's point with the name and address as written (the result's name when none was written). A result SHALL NOT be used when a run of 4 or more digits in the written address is missing from the found address. A name alone SHALL NOT be searched. Nothing SHALL be searched when maps are off for the server or for the person, for an end-to-end encrypted account, or beyond 5 addresses in one call. Searches SHALL be sent only once the whole call is valid. Nothing found, a failed or slow search or a spent limit SHALL keep the location as written and SHALL NOT stop the write. A location that then links no saved location SHALL become one, with its name (or the address's first line), address and point, and the task SHALL link it: unless a live saved location has the same address, ignoring case and spacing (the same name when no address is written), or a point within 50 metres with the same name or the same house numbers, which SHALL be linked instead; one call SHALL create each place once. A location with coordinates only, an end-to-end encrypted account and a token limited to workspaces SHALL keep the location on the task only. The result SHALL list each searched item with whether a point was found and, when found, the found address and point. The location is then an ordinary task location: written through the op log, syncing to every device and converging as one value.

#### Scenario: Address from an invitation
- **WHEN** an assistant creates a task with location `{name: "Example Hall", address: "Musterstr. 5, 80331 München"}` and the search finds "Musterstraße 5, 80331 München"
- **THEN** the task's location keeps that name and address, gets the found point, shows on the Locations map after sync, and the result's `locations` holds `found: true` with the point

#### Scenario: Saved for reuse
- **WHEN** an assistant gives two tasks in one call the location `{name: "Example Hall", address: "Musterstr. 5, 80331 München"}` and the user has no saved location there
- **THEN** one saved location "Example Hall" with that address and the found point is created, both tasks link it, and the location editor no longer offers **Save for reuse** for them

#### Scenario: Same place written another way
- **WHEN** a saved location "Example Hall" exists and an assistant writes `{address: "Musterstraße 5, 80331 München"}` whose found point is 10 metres from it
- **THEN** the task links "Example Hall" and no saved location is created

#### Scenario: Another town
- **WHEN** the search for "Musterstr. 5, 80331 München" finds only "Musterstraße 5, 10115 Berlin"
- **THEN** the location is stored as written without a point and the result says `found: false`

#### Scenario: Saved location
- **WHEN** an assistant writes location `{name: "gym"}` and the user has one saved location named "Gym"
- **THEN** the task links that saved location with its address and point, and nothing is searched

#### Scenario: Maps off
- **WHEN** the owner turned maps off, or the person turned maps off for themselves, and an assistant writes a location with an address
- **THEN** no request leaves the server and the location is stored as written

#### Scenario: Search unavailable
- **WHEN** the address search does not answer within 6 seconds
- **THEN** the task is written with the location as written and the result says `found: false`
