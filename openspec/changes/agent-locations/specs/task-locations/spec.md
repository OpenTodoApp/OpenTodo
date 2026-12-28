## ADDED Requirements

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
