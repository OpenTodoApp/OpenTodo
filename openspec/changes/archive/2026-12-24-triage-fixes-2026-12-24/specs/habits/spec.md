## ADDED Requirements

### Requirement: Completing an overdue habit as a task
While a habit without a target or an amount is overdue and the logical today is one of its scheduled days, completing it from a list row, the task panel or page, a list shortcut or Close the day SHALL be its check-in as "Checking in an overdue habit" says: today gets the record, the days it skipped over stay without one, and the habit moves to its next scheduled day after today, with one Undo. A running time entry on it SHALL stop in the same batch. Completion through the REST API, CalDAV or an assistant tool is unchanged. The writes SHALL be ordinary field operations that work offline and converge as any edit.

#### Scenario: Ticked in a project list
- **WHEN** Stretch, every day, is due 22 December and the person ticks its row on 24 December
- **THEN** 24 December reads done, 22 and 23 December read missed, Stretch is due 25 December, and one Undo makes it due 22 December again with no record for the 24th

### Requirement: Picking a past day's state again clears it
In a past day's menu in the thread and the month grid, choosing the state the day already holds (Done, Tiny version or Skipped) SHALL clear the day as Clear does, as the week board's mark does for a kept day, with one Undo; it SHALL NOT write the same state again.

#### Scenario: Untick a past day
- **WHEN** the person opens 20 December, which reads done, and chooses Done
- **THEN** the day is cleared and reads missed, and the toast offers Undo
