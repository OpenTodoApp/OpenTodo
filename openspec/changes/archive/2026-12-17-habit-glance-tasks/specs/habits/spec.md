# Habits Delta: Today glance counts tasks

## ADDED Requirements

### Requirement: Today glance counts task completions only
The phone Today glance (`doneToday`/`glanceOf` in `TodayGlance.tsx`) SHALL exclude habit occurrence records (rows whose `series_id` references a habit series) from `doneToday`, while still counting plain and non-habit repeating task completions on the logical today with `skipped: false`. Habits keep their separate Habits count.

#### Scenario: A habit check-in does not move the ring
- **WHEN** a user checks in a habit today
- **THEN** the Today glance numerator and total are unchanged and the habit appears in the Habits count

#### Scenario: Plain and repeating task completions still move the ring
- **WHEN** a user completes a plain task or a non-habit repeating task due today
- **THEN** the Today glance numerator increases by one and the total is unchanged
