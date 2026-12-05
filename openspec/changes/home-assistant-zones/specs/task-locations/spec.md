## ADDED Requirements

### Requirement: Home Assistant zones as saved locations
The server SHALL accept Home Assistant's whole zone list through `PUT /api/v1/places/home-assistant` (`{zones: [{id, name, lat, lon}]}`, at most 100 zones, unique ids of 1 to 255 characters, a name of 1 to 200 characters after trimming, a latitude from -90 to 90 and a longitude from -180 to 180) and make the user's places marked `managed_by: "homeassistant"` match it, writing ordinary place operations in one batch that applies whole or not at all: a zone with no place SHALL create one after the user's other places, with its name and coordinates and no address; a renamed or moved zone SHALL change only that field of its place; a place whose zone is missing SHALL be deleted as a tombstone, so tasks linked to it keep the location stored in them; a zone that comes back SHALL restore its place. Each zone SHALL have one place id per account, so a repeated or concurrent list writes the same places, and an unchanged list SHALL write nothing. The answer SHALL be `{created, updated, removed}`. Places without that mark SHALL never be changed by the route. The route SHALL require a signed-in session or a `full` or `admin` token; `read` and `agent` tokens SHALL get 403 `insufficient_scope`, an invalid list 400 `invalid_input` with nothing written, and an end-to-end encrypted account 409 `encryption_enabled`. The server SHALL make no request to Home Assistant. Devices SHALL receive the changes on their next sync like any place change, and a device offline meanwhile SHALL keep the order it gave the places.

On the Locations page, a place from Home Assistant SHALL keep Move up and Move down, SHALL show Edit and Delete disabled with the reason "Change it in Home Assistant.", and its pin SHALL not drag on the map. The location editor SHALL offer it like any saved location, and typing any other location SHALL keep working.

#### Scenario: First list
- **WHEN** the integration sends the zones Home and Gym for a user who has the place Mum's
- **THEN** the answer is `{created: 2, updated: 0, removed: 0}`, the user's devices list Mum's, Home and Gym after sync, and Mum's is unchanged

#### Scenario: Same list again
- **WHEN** the same list is sent again
- **THEN** the answer is `{created: 0, updated: 0, removed: 0}` and no operation is written

#### Scenario: Renamed zone
- **WHEN** Gym is renamed "Gym (new)" in Home Assistant and the list is sent
- **THEN** only the place's name changes, and a task linked to it shows "Gym (new)" without a write to the task

#### Scenario: Removed zone
- **WHEN** a list without Gym is sent while a task's location links to Gym
- **THEN** Gym is no longer offered in the location editor or listed on the Locations page, and the task keeps showing Gym at its position

#### Scenario: Zone comes back
- **WHEN** a later list holds Gym again
- **THEN** the same place is restored, after the user's other places

#### Scenario: Unauthenticated or limited token
- **WHEN** the route is called without credentials, or with a `read` or `agent` token
- **THEN** the answer is 401 `unauthorized`, or 403 `insufficient_scope`, and nothing is written

#### Scenario: Invalid list
- **WHEN** the list has a zone without coordinates, a blank name, a latitude of 91, an id twice or more than 100 zones
- **THEN** the answer is 400 `invalid_input` and no place is written

#### Scenario: Encrypted account
- **WHEN** a user with end-to-end encryption sends a list
- **THEN** the answer is 409 `encryption_enabled` and nothing is written

#### Scenario: Read-only in the app
- **WHEN** the user opens the menu of the Home Assistant place Home on the Locations page
- **THEN** Edit and Delete are disabled with the reason "Change it in Home Assistant.", Move down moves it, and selecting it on the map leaves its pin fixed
