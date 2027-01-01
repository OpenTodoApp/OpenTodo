## ADDED Requirements

### Requirement: Repeat rules built with pickers
Custom… in the Repeat segment SHALL let the user build any rule of the stored grammar with choices alone, without typing: how often (a number and day, week, month or year) and whether it counts from completion; for weeks, one or more weekdays; for months, one or more days of the month, the last day, or an ordinal (first to fourth, or last) with a weekday or a working day; for years, its date or an ordinal weekday of a month; and the end (never, on a date, or after a number of times). The choices SHALL read as one sentence in the interface language whose words open them, with the next three dates under it, and SHALL write the same stored rule that typing the rule writes. A combination the grammar cannot store SHALL not be written. A rule the choices cannot show SHALL open as text, and the typed field SHALL stay available. Offline, a choice SHALL apply locally at once and converge like any other rule edit.

#### Scenario: Two days of the month
- **WHEN** the user opens Custom…, chooses every 1 month and the days 1 and 10
- **THEN** the task repeats on the 1st and the 10th of each month, the sentence reads "Every month on days 1 and 10, forever", and the next three dates are shown

#### Scenario: Every six months on the last working day
- **WHEN** the user chooses every 6 months on the last working day
- **THEN** the stored rule is the same one typing `every 6 months on the last weekday` stores

#### Scenario: Ends after a number of times
- **WHEN** the user chooses every week on Monday and ends after 10 times
- **THEN** the series stops after its tenth occurrence

#### Scenario: Typed rule still works
- **WHEN** a task's rule was typed as `every 2nd tuesday`
- **THEN** Custom… reads "Every month on the second Tuesday", and Type a rule instead shows the typed field

#### Scenario: A combination that cannot be stored
- **WHEN** the user chooses several days of the month every 2 months
- **THEN** nothing is written and the segment says it can't repeat like this yet

#### Scenario: Offline
- **WHEN** the device is offline and the user builds a rule with the choices
- **THEN** the rule applies locally at once and syncs like any other rule edit
