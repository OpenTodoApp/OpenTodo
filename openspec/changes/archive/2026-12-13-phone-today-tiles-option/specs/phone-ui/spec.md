## MODIFIED Requirements

### Requirement: Today at a glance
Below 768 px, Today in the phone UI SHALL show up to three tiles under its title and above its list: Done today, a ring of the tasks completed today out of those and the day's open tasks; Up next, the first open task of today at a time still ahead, or when none is, the day's first open task without a time; and Late, the number of tasks from earlier days. Tapping Up next SHALL open that task's page; tapping Late SHALL scroll the list to the Earlier group. A tile with nothing to show SHALL be left out, and on a day with no task and nothing late there SHALL be no tiles. The tiles SHALL count only what Today lists and the tasks completed today, so they agree with the list, also while Done today is hidden. Presentation only: no tile writes anything. The person SHALL be able to hide the tiles on the device with **Cards**, Show or Hide, in Today's Display options below 768 px; Show is the default. While they are hidden, Today SHALL show no tile and the bar SHALL show no ring for them, the Android app's native Today SHALL show no tile, and the rest of Today SHALL be as before. The choice SHALL be stored on the device only, never synced, and SHALL work offline; Reset of the display options SHALL leave it as it is.

#### Scenario: A day in progress
- **WHEN** Today lists three tasks at 11:00, 14:00 and 18:00 and one from yesterday, one task was completed this morning, and it is 12:30
- **THEN** Done today reads 1 of 4 with its ring a quarter full, Up next shows the 14:00 task, and Late reads 1

#### Scenario: The evening
- **WHEN** every timed task of the day is past and one task of the day has no time
- **THEN** Up next shows the task without a time

#### Scenario: Late goes to the late tasks
- **WHEN** the user taps Late
- **THEN** the list scrolls to the Earlier group

#### Scenario: An empty day
- **WHEN** Today has no task and nothing is late
- **THEN** no tile is shown

#### Scenario: Cards hidden
- **WHEN** the person sets Cards to Hide in Today's Display options on a phone
- **THEN** Today shows no Up next, Done today or Late tile and no ring in the bar, its list starts under the title and the briefing, and another device of the person still shows the tiles
