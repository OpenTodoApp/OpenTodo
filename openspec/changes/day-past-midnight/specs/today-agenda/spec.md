## ADDED Requirements

### Requirement: Today's agenda past midnight
Today's agenda SHALL list the timed events of the logical today that fall after midnight and before the next day start, after the others and with `+1` after their time. With a day start of `00:00` nothing SHALL change.

#### Scenario: A late event
- **WHEN** the day start is `05:00` and an event runs 2026-10-15 00:30 to 01:30 while the logical today is 2026-10-14
- **THEN** the agenda lists it last as `00:30 +1`
