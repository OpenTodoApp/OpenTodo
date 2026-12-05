## ADDED Requirements

### Requirement: One date sheet for scheduling on a phone
Below 768 px, every way of scheduling one task SHALL open the phone date sheet: the task page's Do row, a swipe to the left on a row, and "Schedule…" in a row's menu, whether the menu was opened by a touch hold or by the row's More button. There SHALL be no list of choices with "Pick a day…" on a phone; every day of the month shown SHALL be one tap away in the sheet. Opened from a row (the swipe or the menu), the sheet SHALL also offer Someday and, under the month, the slots of today and of the task's day that do not hold the task yet, at most four; a picked day SHALL keep the task's time of day, take a parked task out of Someday, and be one step of undo history named "Rescheduled" with the Undo toast, as the earlier Schedule sheet's choices were. Choosing a slot SHALL add the task to it as before. Every choice is a local operation: it SHALL work offline and converge on every device like the same choice made anywhere else. From 768 px nothing changes.

#### Scenario: Schedule from a row's menu
- **WHEN** the person holds a row on a 390 px phone and chooses "Schedule…"
- **THEN** the date sheet opens with the quick choices, the month and Someday, and no "Pick a day…"

#### Scenario: A specific day in one tap
- **WHEN** the sheet is open from the menu and the person taps the 24th of the month shown
- **THEN** the sheet closes, the task is due on the 24th with its time kept, and the Undo toast reads "Rescheduled"

#### Scenario: A parked task
- **WHEN** the person schedules a task parked in Someday for tomorrow from a row
- **THEN** the task is due tomorrow and no longer in Someday, and one Undo parks it again without a date

#### Scenario: A slot today
- **WHEN** today has a slot "Admin" at 16:00 and the person opens the sheet from a row of another day's task
- **THEN** the sheet offers "Add to Admin 16:00" under the month, and choosing it adds the task to the slot

#### Scenario: A tablet
- **WHEN** the person chooses "Schedule…" in a row's menu at 1024 px with touch
- **THEN** the Schedule sheet with its list of choices opens, as before
