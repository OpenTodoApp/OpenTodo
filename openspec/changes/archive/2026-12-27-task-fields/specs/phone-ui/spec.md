## MODIFIED Requirements

### Requirement: What a task could have, in one Add row
On a phone the task page SHALL show as rows the facts the task has, and always Do, Reminder and Project while the person may change the task, each in a quiet tone with its action ("Set a date", "Add a reminder", "Choose a project") while unset, in the desktop column's order and words (see `web-app` "Task facts: what is set, and Add"); the parent task is its row, and the menu's Open parent task opens it, with no line under the title. While the person may change the task, the last card SHALL end with one Add details row, 48 px tall like the facts, that opens a sheet offering every other fact the task has no value for, grouped as on the desktop task page (see `web-app` "Task facts: what is set, and Add"), then the attach choices (files, a link); there SHALL be no chips and no paperclip under the note. Picking a fact SHALL show its row with its sheet open, and the row SHALL leave again when the sheet closes without a value. A fact that gets a value SHALL stay a row. Tapping a fact SHALL open its sheet, and a fact that can be unset, Priority included, SHALL have Clear there, which clears it through an op like any edit; the row then leaves and Add details offers it again. With a stored task fields layout (see `appearance-preferences` "Task fields preference"), its Always fields SHALL replace Do, Reminder and Project as the facts always shown, the rows SHALL be one card in the person's order, and a Hidden field SHALL NOT be offered in Add details while a value it has still shows. The sheet SHALL end with **Customise fields…**, which opens Settings → Appearance → Layout at Fields. A reader SHALL see no Add details row and only the facts the task has.

#### Scenario: A task with only a date
- **WHEN** the person opens a repeating task that has only a date and a project on a 390 px phone
- **THEN** the cards read Do, Reminder (Add a reminder), Repeat and Project, the last card ends with Add details, and nothing else stands between the cards and the subtasks

#### Scenario: Add a deadline
- **WHEN** the person taps Add details, picks Deadline and then Friday
- **THEN** Deadline shows as a row in the cards with Friday, and Add details no longer offers it

#### Scenario: A task without a date
- **WHEN** the person opens a task without a date and taps the Do row, which reads Set a date
- **THEN** the date sheet opens, and once a day is picked the Do row shows it

#### Scenario: Clear a priority
- **WHEN** the person taps Priority on a task, then Clear
- **THEN** the task has no priority, the Priority row leaves and Add details offers Priority again

#### Scenario: Attach
- **WHEN** the person taps Add details on a task they may change
- **THEN** the sheet ends with Choose files… and Add a link…

#### Scenario: Layout on a phone
- **WHEN** the person's layout has Start, Do, Deadline and Labels Always, in that order, every other field If set, and they open a task due today in Casa on a 390 px phone
- **THEN** one card reads Start (Set a start), Do (Today), Deadline (Set a deadline), Labels (Add labels), then Project (Casa), and ends with Add details
