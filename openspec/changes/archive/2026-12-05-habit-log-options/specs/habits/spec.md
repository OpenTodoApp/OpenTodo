## MODIFIED Requirements

### Requirement: Habit page
While Habits is on, a habit SHALL open a page of its own at `/habits/<id>` from its row, Today's strip and links, and wherever its task page or panel would open for an open habit series. The page SHALL show a way back to Habits, the title, one line with how often, the part of the day and the anchor, the tiny version, strength, kept and both streaks, today's log row, the month history with editable past days, and a menu with Edit, Graduate or Resume, Open as a task, Stop tracking as a habit and Delete. Today's log row SHALL come first in the page, at every width, and SHALL hold a Check in button for the current occurrence and, beside it, **Tiny version** while the occurrence is not kept and the habit has no amount, and **Skip**, named Skip this day in its tooltip, where "Skip this day" offers it; once kept, it SHALL hold Done today alone. Tiny version SHALL log the tiny version as "Tiny version and anchor" specifies, and its tooltip SHALL name the habit's tiny version when it has one. A graduated habit SHALL show no log row. The page's menu SHALL not repeat Tiny version or Skip this day. The page SHALL show no task-only fields (sections, deadlines, estimates, dependencies, subtasks) and no task-series wording such as the past-occurrences scope note. **Open as a task** SHALL show the task's ordinary page. An occurrence record SHALL still open as a task. The page SHALL render from the device's rows only, offline too, and be operable with the keyboard alone.

#### Scenario: Open a habit
- **WHEN** the user opens Read from the Habits screen
- **THEN** the address is `/habits/<id>` and the page shows "Every day · This Evening · After dinner", the tiny version, its numbers, Check in and the month history, and no section, deadline or estimate field

#### Scenario: From a link or search
- **WHEN** the user opens Read from search or a link to its task
- **THEN** the habit page is shown, and Open as a task in its menu shows the full task page

#### Scenario: Edit
- **WHEN** the user chooses Edit, changes the title to "Read a book" and saves
- **THEN** the series has the new title in one batch with one Undo, and no question about past occurrences is asked

#### Scenario: Three ways to log today
- **WHEN** the user opens Read, due today and not yet kept, whose tiny version is "One page"
- **THEN** Check in, Tiny version and Skip stand side by side at the top of the page, Tiny version's tooltip reads "Log the tiny version: One page", Skip's reads "Skip this day", and the menu offers neither

#### Scenario: Log the tiny version from the page
- **WHEN** the user presses Tiny version on Read's page
- **THEN** today reads tiny, Read moves on as for a check-in, the row shows Done today alone, and one Undo takes it back, offline too

#### Scenario: Skip from the page
- **WHEN** the user presses Skip on Run's page on a Wednesday
- **THEN** Wednesday reads skipped, Run's streak holds, and Run is due on Friday

#### Scenario: A target habit's page
- **WHEN** the user opens Gym, "3 times a week", not yet checked in today
- **THEN** the row shows Check in and Tiny version, and no Skip

### Requirement: Skip this day
While Habits is on, a habit's row menu, the phone row's sheet and the habit page's log row (as **Skip**) SHALL offer **Skip this day** when its current occurrence is due today or earlier and is not kept, unless the habit has a target or an amount. It SHALL skip the current occurrence exactly as Skip does in a repeating task's menu, keeping the streak, with one Undo, offline too.

#### Scenario: A rest day
- **WHEN** the person chooses Skip this day on Run on a Wednesday
- **THEN** Wednesday reads skipped, Run's streak holds, and Run is due on Friday

#### Scenario: Not for a target
- **WHEN** the person opens Gym's menu, "3 times a week"
- **THEN** Skip this day is not offered
