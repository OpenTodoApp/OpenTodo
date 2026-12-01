## MODIFIED Requirements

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

## ADDED Requirements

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
