## MODIFIED Requirements

### Requirement: Tracked time on rows and in Today
When a task has entries its row SHALL show the tracked total in the estimate chip as `tracked / estimate` (`35m / 1h`), or `35m tracked` without an estimate; a running entry SHALL count to the current minute. Today's page header SHALL show the day's tracked total (the user's entries that started on the local day, running ones to now) beside the planned total (the estimates of the open tasks listed), both computed on the device and both live; a total that is zero SHALL be left out, and with both zero the header shows neither. The tracked total SHALL be a link that opens Statistics on Today (statistics "Opening Statistics on a period"), on every screen size, the phone screens included; the planned total SHALL stay plain text. The link SHALL be told apart from the text around it by more than colour, SHALL be reachable by keyboard in the header's reading order, and SHALL have a touch target of at least 44 px tall on a touch screen that takes its own room in the line and overlaps nothing around it. Nothing SHALL be stored or sent for these figures or for the link, which works offline like Statistics.

#### Scenario: Chip with tracked and estimate
- **WHEN** a task estimated at one hour has entries totalling 35 minutes
- **THEN** its row chip reads `35m / 1h` and its accessible name reads "35 minutes tracked of 1 hour estimated"

#### Scenario: Today totals
- **WHEN** Today lists open tasks estimated at 3 hours and the user tracked 1 hour 20 minutes since midnight
- **THEN** the header reads "3h planned · 1h 20m tracked" and the tracked figure grows as the running entry ticks

#### Scenario: Offline totals
- **WHEN** the device is offline
- **THEN** rows and Today show the same totals from local data with no request

#### Scenario: Nothing tracked yet
- **WHEN** Today lists open tasks estimated at 3 hours and the user has tracked nothing today
- **THEN** the header reads "3h planned", without "0m tracked" and without a link

#### Scenario: From Today to today's entries
- **WHEN** the header reads "3h planned · 1h 20m tracked" and the user activates "1h 20m tracked"
- **THEN** Statistics opens on Today with today's entries listed under the tiles, and going back returns to Today

#### Scenario: By keyboard
- **WHEN** the user tabs into Today's header and presses Enter on the tracked total
- **THEN** Statistics opens on Today and focus is on its heading, so the next Tab reaches the period chooser

#### Scenario: On a phone
- **WHEN** Today is open on a 390 px touch screen and the user taps "1h 20m tracked" in the lead line under the title
- **THEN** Statistics opens on Today in the phone screens, and the system's back gesture returns to Today where it was

#### Scenario: Offline link
- **WHEN** the device is offline and the user activates the tracked total
- **THEN** Statistics opens on Today from local data with no request

#### Scenario: Time tracking switched off
- **WHEN** the current workspace has Time tracking switched off
- **THEN** Today's header shows no tracked total and no link, as before
