# Habits Delta: Today glance counts tasks

## ADDED Requirements

### Requirement: Today glance counts task completions only
The phone Today glance (`doneToday`/`glanceOf` in `TodayGlance.tsx`) SHALL count only rows that are not occurrence records (`series_id` unset) with `completed_at` on the logical today and `skipped: false`. Habit check-ins, tiny versions, skips, and slip records SHALL NOT contribute to the glance numerator or total. Habits keep their separate Habits count.

#### Scenario: A slip does not move the ring
- **WHEN** a user logs a slip on an avoidance habit today
- **THEN** the Habits count drops by one and the Today glance numerator and total are unchanged

#### Scenario: A build-habit check-in does not move the ring
- **WHEN** a user checks in a build habit today
- **THEN** the Today glance numerator and total are unchanged and the habit appears in the Habits count

#### Scenario: A task completion still moves the ring
- **WHEN** a user completes a plain task due today
- **THEN** the Today glance numerator increases by one and the total is unchanged
