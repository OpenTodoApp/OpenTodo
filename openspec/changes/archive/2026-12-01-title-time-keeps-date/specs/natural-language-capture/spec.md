## MODIFIED Requirements

### Requirement: Parsing while editing a title
The task panel's title field and the inline title editor SHALL parse the text the user types during the current edit with the same grammar, chips, dismissal and quoting as quick add. Text that was in the title when the edit began SHALL never be parsed. On commit, every recognised attribute SHALL be applied to the task (due, deadline, start, evening, priority, estimate, recurrence, reminders and project overwrite; labels are added to the task's labels) and its token SHALL be removed from the title, as one undoable change that applies locally at once and converges per field like any edit. A time typed alone (no date phrase, no time that fixes its own date such as `in 2 hours`, no recurrence and no deadline of today) SHALL keep the date the task already has, as the viewer sees it, when that date is after the viewer's logical today and not after a deadline typed in the same edit, and set only its time; the due keeps the task's time zone when it has one, and the due chip SHALL show that date before the commit. A task due on the logical today or earlier, after a deadline typed in the same edit, or with no due date, SHALL get the date quick add gives the same line: the logical today, or the first later day on which the time is still ahead, counted with the viewer's day start. A date, a day word, a relative time or a recurrence typed in the edit SHALL set the date as in quick add. A repeating task SHALL keep its current occurrence's date and its rule. Fields of tasks the user cannot edit SHALL not parse.

#### Scenario: Add a date and a priority while editing
- **WHEN** a task is titled "Call the bank" and the user appends ` tomorrow p1` in the panel title and presses Enter
- **THEN** the title is "Call the bank", the task is due tomorrow with priority 1, and the toast offers Undo for the whole change

#### Scenario: Old text is not re-read
- **WHEN** a task titled "Review may report" (saved with the date dismissed) is edited by appending ` draft`
- **THEN** no date chip appears, and the title becomes "Review may report draft" with no due date set

#### Scenario: Labels are added, not replaced
- **WHEN** a task has the label "errand" and the user types ` @deep-work` into its title and commits
- **THEN** the task has both labels, "errand" and "deep-work"

#### Scenario: Move with a project token
- **WHEN** a task in the Inbox is edited inline by typing ` #Work` and committed
- **THEN** the task moves to the project "Work" and the title no longer contains `#Work`

#### Scenario: Offline edit
- **WHEN** the device is offline and the user appends ` friday` to a title and commits
- **THEN** the due date and the new title apply at once and sync when online, converging with other devices' edits per field

#### Scenario: Viewer
- **WHEN** a viewer of a shared project focuses a task title
- **THEN** the title is not editable and nothing is parsed

#### Scenario: A time alone keeps the date
- **WHEN** a task titled "Call Anna" is due Friday 2026-10-16, it is 10:00 on 2026-10-09, and the user appends ` at 9` and commits
- **THEN** the title is "Call Anna" and the task is due `{date: "2026-10-16", time: "09:00"}`, not today or tomorrow, and the due chip read Friday before the commit

#### Scenario: A task due today or overdue
- **WHEN** it is 10:00 on 2026-10-09 and a task due 2026-10-09, or overdue since 2026-10-01, is edited by appending ` at 9`
- **THEN** the task is due `{date: "2026-10-10", time: "09:00"}`, the next 09:00 still ahead, never a time already past

#### Scenario: The logical day
- **WHEN** the day start is 04:00, it is 00:30 on Saturday 2026-10-10 so the logical today is Friday 2026-10-09, and a task due 2026-10-09 is edited by appending ` at 2am`
- **THEN** the task is due `{date: "2026-10-10", time: "02:00"}`, still ahead

#### Scenario: A date after a deadline typed in the same edit
- **WHEN** it is 10:00 on Friday 2026-10-09 and a task due Monday 2026-10-19 is edited by appending ` 9am deadline friday`
- **THEN** the deadline is 2026-10-16 and the task is due `{date: "2026-10-10", time: "09:00"}`, the quick-add day, because its Monday is after the deadline

#### Scenario: A date before a deadline typed in the same edit
- **WHEN** a task due Wednesday 2026-10-14 is edited by appending ` 9am deadline friday` on 2026-10-09
- **THEN** the deadline is 2026-10-16 and the task is due `{date: "2026-10-14", time: "09:00"}`

#### Scenario: A zoned due
- **WHEN** a task is due 23:30 on 2026-10-16 in America/New_York, the viewer is in UTC (03:30 on the 17th), and the user appends ` at 9`
- **THEN** the task is due `{date: "2026-10-17", time: "05:00", tz: "America/New_York"}`, 09:00 on the 17th for the viewer

#### Scenario: A day word still moves the date
- **WHEN** the same task is edited by appending ` tomorrow at 9`
- **THEN** the task is due `{date: "2026-10-10", time: "09:00"}`

#### Scenario: A task without a date
- **WHEN** a task with no due date, or with a deadline and no due date, is edited by appending ` at 9` at 10:00 on 2026-10-09
- **THEN** the task is due `{date: "2026-10-10", time: "09:00"}`, as quick add reads the same line

#### Scenario: A repeating task
- **WHEN** a task repeating `every week` with its occurrence on 2030-01-07 is edited by appending ` at 7`
- **THEN** the task is due `{date: "2030-01-07", time: "07:00"}` and still repeats `every week`
