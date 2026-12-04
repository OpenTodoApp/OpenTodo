## ADDED Requirements

### Requirement: A second tap opens a calendar task
On a touch screen, a second tap on the same task in the calendar (a Day or Week block, a lane or overflow row, Week's agenda or a Month row) within 350 ms of the first SHALL open the task as a double-click does; the first tap SHALL select it as before. A tap on another task, or a second tap later than that, SHALL only select. Mouse and pen clicks SHALL be unchanged.

#### Scenario: Double-tap a block
- **WHEN** the user taps a task's block in Week on a phone and taps it again at once
- **THEN** the task opens

#### Scenario: Slow taps
- **WHEN** the second tap comes a second after the first
- **THEN** the task stays selected and does not open
