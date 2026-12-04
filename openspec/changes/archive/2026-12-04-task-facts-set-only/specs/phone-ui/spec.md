# Spec Delta

## MODIFIED Requirements

### Requirement: The look of the phone lists
Below 768 px every phone list SHALL draw a soft light of the accent behind its title that fades before the first rows, and its bar at the top SHALL be clear until the title has scrolled away and then frosted with its hairline. A card of phone rows, a tile and the task page's cards and the date sheet's groups SHALL have the phone card radius (16 px). The light SHALL NOT print. Presentation only.

#### Scenario: The title in the light
- **WHEN** Today is open at the top on a phone, in the light or the dark theme
- **THEN** a wash of the accent shows behind the title and is gone before the first group, and the bar at the top has no hairline

#### Scenario: Scrolled away
- **WHEN** the user scrolls Today until its title has left the screen
- **THEN** the bar at the top shows the title over a frosted canvas with its hairline, and the rows never show through it

#### Scenario: Fields to add
- **WHEN** a task with only a date and a project is open on a 360 px phone
- **THEN** Start, Deadline, Reminder and the other fields without a value are neither tiles nor rows: they are items of the sheet the Add row opens

## REMOVED Requirements

### Requirement: The task page's bar
**Reason**: It left Attach and Add a link to the Attach chip, which is gone.
**Migration**: See "The task page's bar, Back and the menu": the same bar, with Attach and Add a link in the Add row.

### Requirement: What a task could have, as chips
**Reason**: A row of up to thirteen chips between the facts and the comments listed everything the task did not have (interface guide rule 3: show what is set, offer what is not, at most seven things by default).
**Migration**: The facts the task has no value for, and Attach, are items of one Add row at the end of the cards; see "What a task could have, in one Add row".

## ADDED Requirements

### Requirement: What a task could have, in one Add row
On a phone the task page SHALL show as rows only the facts the task has, the date included only when it has one, in the desktop column's order and words (see `web-app` "Task facts: what is set, and Add"); the parent task is its row, and the menu's Open parent task opens it, with no line under the title. While the person may change the task, the last card SHALL end with one Add row, 48 px tall like the facts, that opens a sheet offering every fact the task has no value for, grouped as on the desktop task page (see `web-app` "Task facts: what is set, and Add"), then the attach choices (files, a link); there SHALL be no chips and no paperclip under the note. Picking Do SHALL open the date sheet; picking another fact SHALL show its row with its sheet open, and the row SHALL leave again when the sheet closes without a value. A fact that gets a value SHALL stay a row. A reader SHALL see no Add row.

#### Scenario: A task with only a date
- **WHEN** the person opens a repeating task that has only a date and a project on a 390 px phone
- **THEN** the cards read Do, Repeat and Project, the last card ends with Add, and nothing else stands between the cards and the subtasks

#### Scenario: Add a deadline
- **WHEN** the person taps Add, picks Deadline and then Friday
- **THEN** Deadline shows as a row in the cards with Friday, and Add no longer offers it

#### Scenario: A task without a date
- **WHEN** the person opens a task without a date, taps Add and picks Do
- **THEN** the date sheet opens, and once a day is picked the Do row shows it

#### Scenario: Attach
- **WHEN** the person taps Add on a task they may change
- **THEN** the sheet ends with Choose files… and Add a link…

### Requirement: The task page's bar, Back and the menu
On a phone the task page's bar SHALL hold Back, named by the list the task was opened from, and the task's menu, and no other control. When the task was opened from a list, the menu SHALL start with Next task, carrying the task's place in the list ("4 of 10"), and Previous task, each disabled at the list's end; `j` and `k` SHALL step as before. The menu SHALL NOT offer Attach or Add a link, which the Add row holds.

#### Scenario: Step from the menu
- **WHEN** the person opens the fourth of ten tasks of Today on a phone, opens the menu and chooses Next task
- **THEN** the fifth task's page shows in place, and its menu says "5 of 10" once, under Next task

#### Scenario: Attach from the Add row only
- **WHEN** the person opens the menu of a task they may change on a phone
- **THEN** the menu offers neither Attach nor Add a link, and the Add row at the end of the cards offers both
