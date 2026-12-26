## ADDED Requirements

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
