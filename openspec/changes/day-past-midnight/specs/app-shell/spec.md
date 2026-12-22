## ADDED Requirements

### Requirement: Schedule lists the logical day past midnight
The sidebar Schedule SHALL list the timed tasks and events of the logical today whose time is before the day start of the next date, after those before midnight, each with `+1` after its time, and SHALL not list them again on the next logical day. The time shown at its top SHALL read the clock time. With a day start of `00:00` nothing SHALL change.

#### Scenario: A task at 01:00
- **WHEN** the day start is `05:00`, it is 23:30 on 2026-10-14 and a task is due 2026-10-15 at 01:00
- **THEN** the Schedule lists it as `01:00 +1`

#### Scenario: Still the same day after midnight
- **WHEN** the day start is `05:00`, it is 00:30 on 2026-10-15 and that task is due at 01:00
- **THEN** the logical today is still 2026-10-14 and the Schedule still lists it as `01:00 +1`
