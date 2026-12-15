## ADDED Requirements

### Requirement: Recurring checklists
A task SHALL have the additive field `reopen_subtasks` (a boolean, false by default), converging by last-writer-wins and set offline by "Reopen subtasks when it repeats" under the rule in the detail panel of a repeating task that is not a habit, or by `create_tasks` and `update_tasks`. While it is true, every completion that moves the series to its next occurrence SHALL, in the same batch, reopen (write `completed_at` null on) each completed live descendant of the series that has no rule of its own: on the device, and on the server for the REST API, CalDAV, public links and pages, the assistant tools, rules and routines. Trashed subtasks SHALL stay in the Trash, and a subtask with its own rule SHALL follow it. One Undo SHALL take back the completion and the reopening together, and the reopening SHALL converge like any edit. A completion that ends the series SHALL reopen nothing.

#### Scenario: A weekly checklist
- **WHEN** "Weekly review" repeats every week, reopens its subtasks, and the user ticks "Empty the inbox" and "Plan the week" and then completes the review
- **THEN** the review moves to next week and both subtasks are open again, while a trashed subtask stays in the Trash

#### Scenario: Without the option
- **WHEN** the same review does not reopen its subtasks and is completed
- **THEN** the subtasks stay completed, as before
