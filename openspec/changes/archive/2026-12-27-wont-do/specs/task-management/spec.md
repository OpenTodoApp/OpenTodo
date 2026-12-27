## ADDED Requirements

### Requirement: Won't do
An open task SHALL be closable as "Won't do" from the task's menu, the list row menu and the bulk actions, next to Complete. Closing a task without a recurrence rule as won't do SHALL set its completion time and mark it skipped, and SHALL close its open subtasks the same way unless the user keeps open subtasks on completion; closing a recurring task as won't do SHALL skip its current occurrence as Skip does, and a series whose end condition is reached closes as won't do. A won't-do task SHALL leave open views like a completed task, SHALL be listed among completed tasks drawn faint without a strike, with a dash in its circle and "Won't do" in its accessible name, and SHALL not count as done in Done today, statistics, the briefing, the digest or a habit's history. Reopening it SHALL clear both its completion time and the mark. The action SHALL be one local batch with Undo, so it works offline; it uses the existing `completed_at` and `skipped` fields, so concurrent changes converge by last-writer-wins per field, and a task closed as won't do on one device and completed on another ends closed in the state written last. The assistant's `complete_tasks` tool SHALL take `wont_do: true` to do the same.

#### Scenario: Won't do from the row menu
- **WHEN** the user opens the row menu of the open task "Repaint the fence" and picks Won't do
- **THEN** the task leaves the list, a toast "1 task marked Won't do" offers Undo, and in Completed it is faint, not struck through, with a dash in its circle

#### Scenario: Not counted as done
- **WHEN** the user marks one task Won't do and completes another today
- **THEN** Done today and the day's statistics count one task

#### Scenario: Subtasks
- **WHEN** a task with two open subtasks is marked Won't do
- **THEN** all three are closed and marked skipped in one batch, and Undo reopens all three

#### Scenario: Recurring task
- **WHEN** the user marks a task with `every week` due 2026-12-28 Won't do
- **THEN** it stays open, due 2027-01-04, as after Skip

#### Scenario: Reopen
- **WHEN** the user reopens a won't-do task
- **THEN** its completion time and the skipped mark are cleared and it returns to its list

#### Scenario: Two devices
- **WHEN** device A marks a task Won't do and device B completes it, both offline, and both sync
- **THEN** both devices show the task closed, in the state of the later write

#### Scenario: Assistant
- **WHEN** an agent calls `complete_tasks` with `ids: ["t1"]` and `wont_do: true`
- **THEN** t1 is closed with `skipped` true and the result's status for t1 is `wont_do`
