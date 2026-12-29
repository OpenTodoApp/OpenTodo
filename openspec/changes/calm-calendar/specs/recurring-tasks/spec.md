## MODIFIED Requirements

### Requirement: Projected occurrences in the calendar
While the device's "Show repeating occurrences" switch is on, Day and Week SHALL draw, for every open recurring task they would show, the occurrences that follow its current one inside the shown range: computed on the device from the series row and its occurrence records with the calculator Plan uses (the same dates on every device, offline included), stopped by the rule's end condition, at most 31 per series per range, and never written as an operation, row or cache. A timed projection SHALL be a block at its time sized by the series' estimate, drawn as a dashed outline without a fill, its title in the faint tone; a date-only projection SHALL be a line of faint text with the repeat mark in the day's all-day row, without a box. A projection SHALL be announced as projected with its date. No projection SHALL be drawn on or before the current occurrence, nor before today. The series itself SHALL stay one ordinary block or row on its current date, with the repeat mark. The Month SHALL draw no projection in its cells at any width; the focused day's list under a phone's Month and the Week agenda below 640 px SHALL list projections as dimmed rows after the day's tasks, and the Month's per-day counts SHALL count tasks only.

#### Scenario: Weekday study sessions
- **WHEN** "Study" repeats `every weekday` at 18:00 with a 60-minute estimate, is due Monday the 12th, and the user opens that Week
- **THEN** Monday shows "Study" as an ordinary block at 18:00, and Tuesday to Friday show dashed, unfilled "Study" outlines at 18:00 marked as projected

#### Scenario: A daily task in the Week's all-day row
- **WHEN** "Read ten pages" repeats daily without a time and is due today, Friday
- **THEN** Friday lists it as an ordinary row with the repeat mark, and Saturday and Sunday show "Read ten pages" as faint text with the repeat mark and no box

#### Scenario: A habit on the month
- **WHEN** a habit with `every mon, wed, fri` is due Wednesday the 14th and the user opens the Month on a 1280 px screen
- **THEN** the 14th lists the habit as a row with the repeat mark, and no later cell lists it

#### Scenario: End condition
- **WHEN** a task with `every day for 5 times` has three completed occurrences and is due today
- **THEN** the Week draws one projection, tomorrow, and none after it

#### Scenario: Same projections offline on two devices
- **WHEN** two devices hold the same rows for a series with `every 2 weeks`, one of them offline
- **THEN** both draw the projections on the same days, and no operation about them is queued or uploaded

#### Scenario: Switch off on this device
- **WHEN** the user turns off "Show repeating occurrences" in the calendar's menu and reloads
- **THEN** Day and Week show each series on its current date only, the Plan still draws its projections, and another device of the same account keeps its own setting

#### Scenario: Phone week
- **WHEN** the Week is opened on a 390 px screen with a daily series due today
- **THEN** each following day of the agenda lists the series as a dimmed row with the repeat icon after that day's tasks, and nothing overflows horizontally
