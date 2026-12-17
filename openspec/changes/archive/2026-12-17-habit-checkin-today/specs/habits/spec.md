# Habits Delta: Check-in logs today

## ADDED Requirements

### Requirement: Check-in logs the logical today
When a build habit's logical today is a scheduled day, a check-in (done or tiny) or skip SHALL write that day's occurrence record (`occurrenceId(pieceId, today)`) instead of completing the current occurrence. If the series is due on or before today, the same batch SHALL move the series to the first scheduled date strictly after today; missed days between the old due date and today stay missed. If today is not scheduled, check-in SHALL keep completing the current occurrence (early or catch-up).

#### Scenario: Overdue daily habit checked in today logs today
- **WHEN** a daily build habit is due `2026-12-16`, today is `2026-12-17`, and the user checks in
- **THEN** a done record is written for `2026-12-17`, `2026-12-16` stays missed, the streak restarts at 1, and the series moves to `2026-12-18`

#### Scenario: Uncheck after an overdue check-in restores today as pending
- **WHEN** the habit above is unchecked today
- **THEN** today's record is removed, the series moves back to `2026-12-17`, and `2026-12-16` stays missed

#### Scenario: Unscheduled today keeps occurrence behavior
- **WHEN** a Mon/Wed/Fri habit is due Friday and today is Wednesday, and the user checks in early
- **THEN** Friday's occurrence is completed early and the series rolls as before

### Requirement: Explicit-date logs keep occurrence semantics
Logging with an explicit `date` equal to the series' due date SHALL keep completing that occurrence. Only a log for today while the series is overdue changes to the today-log behavior above.

#### Scenario: REST log for the due date is unchanged
- **WHEN** an authenticated client sends `POST /api/v1/habits/{id}/log` with `{"date": "2026-12-16", "state": "done"}` for a habit due `2026-12-16` (today is `2026-12-17`)
- **THEN** the server completes the `2026-12-16` occurrence and rolls the series exactly as before
