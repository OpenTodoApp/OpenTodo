## ADDED Requirements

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
