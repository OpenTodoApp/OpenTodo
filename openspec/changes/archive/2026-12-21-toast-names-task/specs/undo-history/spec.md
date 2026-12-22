## MODIFIED Requirements

### Requirement: Ticking a task is a step everywhere
Completing or reopening one task with its checkbox or the complete key SHALL record one step in the undo history and show the Undo toast, as in the main list, in every list that offers it: task lists, the Filter view, saved views, the dashboard, the weekly review, the Daily check, the monthly look and the method lists. The step SHALL name the task: "“{title}” completed" or "“{title}” reopened", with the title as the task's row shows it (a web address short), cut to 50 characters ending in "…" so the rest of the message stays in sight, and "Untitled" for a task with no title or one whose title this device cannot decrypt. The toast, its live region, the undo history and the feedback after Undo SHALL use that name. Completing several tasks at once SHALL keep its count ("3 tasks completed"). Undoing it SHALL reopen the task (or, for a repeating task, put the series back on the completed occurrence) and redoing it SHALL complete it again. Completing a task whose time entry runs SHALL end that entry in the same step, and Undo SHALL let it run again, unless the person runs another entry by then: it SHALL then stay closed at the completion, so one entry runs per person. The change SHALL be written locally first, offline too, as ordinary ops that converge through sync.

#### Scenario: Undo a tick in a saved view
- **WHEN** a person ticks "Pay rent" in a saved view and then chooses Undo on the toast
- **THEN** "Pay rent" is open again

#### Scenario: A tick in the Daily check
- **WHEN** a person ticks a task in the Daily check and then presses Ctrl/Cmd-Z with no field focused
- **THEN** the task is open again

#### Scenario: Completing stops tracking
- **WHEN** a person completes from the dashboard the task whose entry has run for 12 minutes
- **THEN** the entry closes with 12 minutes in the same step, and undoing it reopens the task with its entry running

#### Scenario: Another timer started since
- **WHEN** a person completes a task whose entry runs, starts tracking another task, and then undoes the completion
- **THEN** the task is open again, its entry stays closed at the completion, and only the other entry runs

#### Scenario: The toast names the task
- **WHEN** a person presses the complete key on "Pay rent" and the row leaves the list
- **THEN** the toast reads "“Pay rent” completed" with Undo, and Undo says "Undone: “Pay rent” completed."

#### Scenario: A long title
- **WHEN** a person completes "Prepare the 2026 tax return and scan every receipt from the Finance folder"
- **THEN** the toast reads "“Prepare the 2026 tax return and scan every receip…” completed", the title cut to 50 characters
