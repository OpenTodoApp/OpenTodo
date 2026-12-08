## ADDED Requirements

### Requirement: API clients read the time format
`GET /api/v1/me` SHALL carry `time_format`, the account's time format: `"12h"`, `"24h"`, or `"system"` when the account follows its language, has never chosen, or holds a value the server does not know. The field is read-only here; the preference is written through sync like every preference, so a change on one device is in the answer as soon as the server has the op. It needs the same credentials as the rest of the answer.

#### Scenario: A chosen 12-hour clock
- **WHEN** the user chose the 12-hour time format on any device and a REST client calls `GET /api/v1/me`
- **THEN** the answer carries `"time_format": "12h"`

#### Scenario: Never chosen
- **WHEN** the account has never set a time format
- **THEN** the answer carries `"time_format": "system"`

#### Scenario: Without credentials
- **WHEN** a request to `GET /api/v1/me` has no session or token
- **THEN** it is answered `401 unauthorized` and carries no preference
