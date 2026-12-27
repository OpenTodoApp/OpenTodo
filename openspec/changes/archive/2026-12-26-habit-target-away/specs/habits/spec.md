## MODIFIED Requirements

### Requirement: Target habits
A task SHALL have the additive fields `habit_target` (a whole number, 0 for none, at most 31) and `habit_period` (`""`, `week` or `month`), converging by last-writer-wins and editable offline. A habit with a target and a period SHALL have the rule `every day`; it SHALL be offered (in the Today strip and as pending on the Habits screen) on every day of a period until the period holds `habit_target` done records (tiny included), and then rest until the next period begins. A period SHALL begin on the user's first day of the week, or on the first of the month, in their logical today. Days of a target habit SHALL never read as missed. Kept SHALL read "N of T this week" (or "this month"); a period is **met** when it holds at least the target. Strength SHALL be computed over periods with each period adding the share of the target it holds, at most one; the current and best streaks SHALL count consecutive met periods, the current period not counted until met or over. A past period that was not met and holds a skipped day (an [away period](away.md) or a skipped record written through the API) SHALL count as neither met nor not met: it SHALL not break or extend a streak, move strength or count toward at risk; a period that met its target SHALL count as met whatever else it holds. **At risk** SHALL be true when the days left in the current period are fewer than the done records it still needs, or when the two latest periods were both not met. Skipping SHALL not be offered for a target habit.

#### Scenario: Gym three times a week
- **WHEN** Gym has a target of 3 per week, the week starts on Monday, and the user checked in on Monday and Thursday
- **THEN** on Friday Gym is offered and reads "2 of 3 this week", Tuesday and Wednesday read as rest days, not missed

#### Scenario: Target met
- **WHEN** the user checks in Gym on Friday
- **THEN** Gym reads "3 of 3 this week", leaves the Today strip until Monday, and the week counts toward the streak once it is over

#### Scenario: Can't make it any more
- **WHEN** it is Sunday and Gym holds one check-in this week
- **THEN** Gym is at risk, shown without a danger colour

#### Scenario: Same week on two devices
- **WHEN** two offline devices each check in Gym on a different day and both sync
- **THEN** every device reads "2 of 3 this week"

#### Scenario: A week away
- **WHEN** Gym has a target of 3 per week, the user met it in the four past weeks except the third, and sets Away for that third week afterwards
- **THEN** Gym's current streak is 3
