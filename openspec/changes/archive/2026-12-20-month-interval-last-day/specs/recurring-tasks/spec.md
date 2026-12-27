## ADDED Requirements

### Requirement: The last day every N months
The rule grammar SHALL also read `every N months on [the] last day`, stored as `every N months on the last day`; with N = 1, or as `every month on the last day`, it SHALL be stored as the monthly rule (`every last day`). The rule SHALL repeat on the last day of every Nth month counted from the month of the current due date, also when catching up, so a February occurrence does not move the later ones off the month's end; a task without a due date SHALL get the nearest last day of a month. Another ordinal with `day` (`on the 1st day`) SHALL be refused: a numbered day is `every 15th`. It SHALL be a calendar pattern, never completion-relative, and SHALL take `until` and `for N times`. CalDAV SHALL serve it as `FREQ=MONTHLY;INTERVAL=N;BYMONTHDAY=-1` and read that back as the same rule. The rule SHALL be shown in the interface language like the other rules, and the Go and TypeScript calculators SHALL agree on shared vectors.

#### Scenario: Every 6 months on the last day
- **WHEN** a task due 28 February 2027 has `every 6 months on the last day` and is completed on time
- **THEN** it is next due 31 August 2027, not 28 August

#### Scenario: Catching up keeps the months
- **WHEN** a task with `every 6 months on the last day` due 30 June 2026 is completed on 10 February 2027
- **THEN** it is next due 30 June 2027

#### Scenario: Monthly spelled with an interval
- **WHEN** the user enters `every month on the last day`
- **THEN** the stored rule is `every last day`

#### Scenario: Read in the interface language
- **WHEN** the rule `every 6 months on the last day` is shown in German
- **THEN** it reads "Alle 6 Monate am letzten Tag"
