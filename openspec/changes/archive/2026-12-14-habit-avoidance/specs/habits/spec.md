# Habits Delta: Avoidance Habits

## ADDED Requirements

### Requirement: Avoidance habit mode
A habit series SHALL support an optional `habit_mode` field (`""` for a standard build habit, `"avoid"` for an avoidance habit). Any unknown value SHALL be read as a build habit. An occurrence record SHALL support an optional boolean `slipped` field (default `false`). Both fields SHALL be additive, non-content op-log fields so end-to-end encrypted accounts and offline devices compute identical habit statistics.

#### Scenario: Creating an avoidance habit offline and syncing
- **WHEN** a user creates a habit with `habit_mode: "avoid"` and a calendar recurrence while offline
- **THEN** the client writes the task through `mutate()` with `habit: true`, `habit_mode: "avoid"`, and `due.date` set to the first scheduled date
- **AND** after syncing, every device and the server compute the same avoidance habit statistics without requiring any daily check-in ops

#### Scenario: Concurrent slips on two devices converge
- **WHEN** two offline devices both log a slip on the same scheduled date of an avoidance habit
- **THEN** both devices write to the same deterministic occurrence record id (`occurrenceId(pieceId, date)`) with `slipped: true`
- **AND** syncing converges to a single slipped day record without duplicates or conflict

### Requirement: Avoidance day states and streak calculation
For a habit with `habit_mode: "avoid"`, an unlogged scheduled day from the habit's first day up to `today` SHALL read as clean (`done`). A day with a record marked `slipped: true` SHALL read as `slipped`, reset the current streak to `0`, and count as `0` in strength. A day with a record marked `skipped: true` SHALL read as `skipped` and neither increment nor break the streak. The current streak SHALL count consecutive completed clean scheduled days strictly before `today` (`firstDay <= d < today`), and SHALL reset to `0` immediately if `today` is marked `slipped`. An avoidance habit SHALL never report `pending: true` or `overdue: true`.

#### Scenario: Brand-new avoidance habit starts at 0 and ticks up after a clean day
- **WHEN** a daily avoidance habit starts on `2026-12-10` with no occurrence records
- **THEN** on `2026-12-10` its `current` streak is `0`, `pending` is `false`, `overdue` is `false`, and `2026-12-10` has state `done`
- **AND** on `2026-12-11` with no records its `current` streak is `1` and `kept` is `1` of `1`

#### Scenario: Logging a slip resets the streak and clearing restores it
- **WHEN** a daily avoidance habit started on `2026-12-07` has no records on `2026-12-07` through `2026-12-10` and a `slipped` record is logged on `2026-12-10`
- **THEN** on `2026-12-10` its `current` streak is `0`, `best` is `3`, and `2026-12-10` has state `slipped`
- **AND** when `2026-12-10` is cleared (record tombstoned), its `current` streak returns to `3`

#### Scenario: Logging a slip does not move the series anchor date
- **WHEN** a user logs a slip on `today` or any past scheduled day of an avoidance habit
- **THEN** the occurrence record is written with `slipped: true` and `completed_at` set
- **AND** the series' `due` date is unchanged so `firstDay` remains stable

### Requirement: Avoidance habits in REST API, CLI, and MCP
Authenticated calls to `GET /api/v1/habits` and `GET /api/v1/habits/{id}` (and `list_habits` / `get_habit` MCP tools) SHALL include `"mode": "avoid"` on avoidance habits and omit `"mode"` on build habits. `POST /api/v1/habits/{id}/log` (and `log_habit`) SHALL accept `"state": "slipped"` on avoidance habits and `"state": "clear"` to undo a slip.

#### Scenario: Authenticated slip log via REST
- **WHEN** an authenticated client sends `POST /api/v1/habits/{id}/log` with `{"state": "slipped"}` for an avoidance habit
- **THEN** the server applies the occurrence record write through `ApplyStrict` and returns HTTP 200 with the updated habit view showing `streak: 0`

#### Scenario: Unauthenticated or invalid state is rejected
- **WHEN** an unauthenticated client calls `POST /api/v1/habits/{id}/log`
- **THEN** the server returns HTTP 401
- **AND** when an authenticated client sends `{"state": "slipped"}` for a build habit (or `{"state": "tiny"}` for an avoidance habit), the server returns HTTP 400 with `invalid_input`
