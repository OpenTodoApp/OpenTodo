## ADDED Requirements

### Requirement: Danish natural-language capture
Quick Add SHALL offer Danish independently of the interface language and retain English as an active fallback. When Danish is active, both web and Go SHALL read Danish date, time, recurrence, reminder and deadline phrases locally.

#### Scenario: Danish date and half-hour
- **WHEN** today is 2026-10-09 and a user types `Ring i morgen kl. halv 4` with Danish active
- **THEN** the title is `Ring` and the task is due on 2026-10-10 at 03:30

#### Scenario: Dotted times and recurrence intervals
- **WHEN** a user types `Mød i morgen kl. 9.30 om aftenen` with Danish active
- **THEN** the title is `Mød` and the task is due tomorrow at 21:30
- **WHEN** a user types `Gør rent hver 2. uge` with Danish active
- **THEN** the title is `Gør rent` and the recurrence is `every 2 weeks`

#### Scenario: Danish recurrence and reminder
- **WHEN** a user types `Ring hver fredag kl. 15 mind mig 30 minutter før` with Danish active
- **THEN** the title is `Ring`, the recurrence is `every friday`, and a reminder is set 30 minutes before the due time

#### Scenario: Danish deadline
- **WHEN** today is 2026-10-09 and a user types `Send rapport senest 12. november` with Danish active
- **THEN** the title is `Send rapport`, the deadline is 2026-11-12, and there is no due date

#### Scenario: Plain title and English fallback
- **WHEN** a user types `Se klippet Halv 4 igen` with Danish active
- **THEN** the title stays as typed and no date is set
- **WHEN** the user types `Ring tomorrow` with Danish active
- **THEN** the title is `Ring` and its due date is tomorrow
