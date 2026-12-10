# Spec Delta

## MODIFIED Requirements

### Requirement: Subscription fields
A subscription SHALL have either a URL or a device source. A URL subscription SHALL have a URL with scheme `http`, `https` or `webcal` (read as `https`), at most 2,048 characters. A device subscription SHALL have the id and name of the device that uploads it and that device's id for the calendar, as `device-calendars` defines, and no URL. Every subscription SHALL have a name of at most 100 characters, defaulting to the calendar's own name when it has one; a colour from the app's palette; and an enabled flag, on by default. Only URL subscriptions SHALL be fetched by the server. A disabled subscription SHALL not be fetched or accept uploads, and its events SHALL not be served. Subscriptions are server data, so these fields are neither operations nor synced: every device reads them from the server and shows the last list it loaded while offline.

#### Scenario: Invalid URL
- **WHEN** a user submits a `ftp://` URL or an empty one
- **THEN** the response is a 400 `invalid_input` error naming `url` and nothing is stored

#### Scenario: Name from the calendar
- **WHEN** a user adds a URL without a name and the calendar declares the name "Family"
- **THEN** the subscription is named "Family" after its first fetch

#### Scenario: Disable
- **WHEN** a user disables a subscription
- **THEN** its events disappear from the grid after the next refresh and no fetch of it happens until it is enabled again

#### Scenario: Both or neither source
- **WHEN** a user submits a subscription with both a `url` and a `device`, or with neither
- **THEN** the response is a 400 `invalid_input` error and nothing is stored

#### Scenario: Device subscriptions are never fetched
- **WHEN** the fetch worker runs while a user has an enabled device subscription
- **THEN** no outbound request is made for it and its events stay as last uploaded
