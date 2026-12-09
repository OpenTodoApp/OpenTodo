## ADDED Requirements

### Requirement: Quick-add preview chips follow the time format
A due chip that `POST /api/v1/quick-add/parse` returns SHALL write its time on the account's clock: `"9:00 PM"` when the time format is `"12h"`, `HH:MM` when it is `"24h"`, and on `"system"` or unset the clock of the account's language (12-hour for English), as the server's other texts do. The parsed `fields.due.time` stays `HH:MM`.

#### Scenario: A 12-hour account previews an evening time
- **WHEN** an account with the 12-hour time format parses `Do the thing tomorrow 9pm`
- **THEN** the due chip's text ends in `9:00 PM` and `fields.due.time` is `"21:00"`

#### Scenario: A 24-hour account
- **WHEN** an account with the 24-hour time format parses the same line
- **THEN** the due chip's text ends in `21:00`

#### Scenario: An account on the system format
- **WHEN** an account with no time format chosen parses the same line in German
- **THEN** the due chip's text ends in `21:00`, and in English it ends in `9:00 PM`
