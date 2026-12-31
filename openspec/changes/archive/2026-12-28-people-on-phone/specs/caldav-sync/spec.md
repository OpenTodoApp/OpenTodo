# caldav-sync Specification (delta)

## ADDED Requirements

### Requirement: App passwords for contacts
`POST /api/v1/app-passwords` with `"contacts": true` SHALL create an app password that reaches the user's people as an address book and no calendar; with a scope or `events` it SHALL be refused with 400 `invalid_input`. Every other app password SHALL reach no person. The kind SHALL be fixed for the password's life, and its lists SHALL not be changeable.

#### Scenario: Each its own half
- **WHEN** a contacts password requests a calendar, or a calendar password a person
- **THEN** the response is 404

#### Scenario: An older server
- **WHEN** a binary from before contacts passwords reads one
- **THEN** it shows no list to it

#### Scenario: Without a session
- **WHEN** a contacts password is created without credentials
- **THEN** the response is a 401 `unauthorized` error
