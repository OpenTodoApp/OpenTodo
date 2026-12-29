## ADDED Requirements

### Requirement: Objectives, frames and slots through MCP

Behind the write permission gate the MCP server SHALL offer `create_objective`, `update_objective` and `trash_objective`; `create_frame`, `update_frame` and `trash_frame`; and `create_slot`, `update_slot` and `trash_slot`, each changing one item per call and answering with its id and status. Values SHALL be checked as the REST API checks them: an objective's title of 1 to 140 characters on one line and a period that is a quarter `YYYY-Qn` or an ISO week `YYYY-Www`, with at most 5 open objectives per period, refused with `too_many_objectives` when a create, a move to another period or a reopen would make a sixth; a frame's title of 1 to 200 characters, distinct weekdays 1 to 7, a start before its end on the same day, a `#rrggbb` colour, from and until dates in order, and at most 50 live frames; a slot's date, start, length of 15 to 480 minutes in steps of 15, colour and at most 20 distinct tasks. A frame's planning source SHALL name a live project, label or saved view the assistant can see. A slot's listed tasks SHALL be live tasks the assistant can see; a newly listed task SHALL be given the slot's date without a time and taken out of that day's other slots in the same write, a slot moved to another day SHALL take along its shown tasks the caller may date, and when a newly listed task cannot be dated by the caller and is not already due that day nothing SHALL be written. Replacing a slot's list SHALL keep the ids of tasks the assistant cannot see. Trashing SHALL tombstone the item and leave a slot's tasks on their day. The tools SHALL work whatever the objectives switch says. Writes SHALL go through the op log as the user with device `agent:<token-id>`, count against the write limits, be audited and return a `write_id` for `undo_write`, like every write tool; offline devices converge at their next sync by last writer wins per field. On an encrypted account a plaintext title SHALL be refused with `encryption_enabled` unless an opted-in device seals it. A token limited to workspaces SHALL get `token_restricted`. The in-app assistant SHALL NOT offer these tools, and the REST API SHALL keep refusing `agent` tokens on objective, frame and slot writes.

#### Scenario: An assistant adds a weekly objective
- **WHEN** an agent token with both switches on calls `create_objective` with title "Ship the 1.0 release" and period `2026-W53`
- **THEN** the objective exists open in that week, the user's devices show it after their next sync, and the result carries its id and a `write_id`

#### Scenario: The sixth open objective
- **WHEN** `2026-Q1` holds five open objectives and an assistant calls `create_objective` for it, or `update_objective` moves another one into it
- **THEN** the call is refused with `too_many_objectives` and nothing is written

#### Scenario: A frame for deep work
- **WHEN** an assistant calls `create_frame` with title "Deep work", weekdays `1,2,3,4,5`, start `09:00` and end `11:00`
- **THEN** the frame exists and `list_frames` lists its occurrences on weekdays from 09:00 to 11:00

#### Scenario: Invalid frame
- **WHEN** `create_frame` gets weekdays `0,1`, or an end before the start, or a source naming a project kept away from assistants
- **THEN** the call is refused naming the argument and nothing is written

#### Scenario: Tasks into a slot
- **WHEN** an assistant calls `create_slot` for Wednesday at 14:00 with two tasks, one due Friday at 10:00 and one already in Wednesday's "Admin" slot
- **THEN** the slot lists both tasks, both are due Wednesday without a time, and "Admin" no longer lists the second

#### Scenario: A viewer's task
- **WHEN** `update_slot` lists a task due Friday in a project where the user is a viewer
- **THEN** the call is refused with `forbidden` naming the task and nothing is written

#### Scenario: Taken back
- **WHEN** the assistant calls `undo_write` with confirm true on the `write_id` of that `create_slot`
- **THEN** the slot goes to the Trash and both tasks get their earlier due dates and slots back

#### Scenario: Not for every caller
- **WHEN** a read-only token, a token limited to workspaces or the in-app assistant tries `create_frame`
- **THEN** the read-only token gets `token_scope`, the limited token `token_restricted`, the in-app assistant is not offered the tool, and nothing is written

## MODIFIED Requirements

### Requirement: Objectives in reads
`tools/list` SHALL advertise a read-only `list_objectives` tool that takes an optional `period` (a quarter or an ISO week) and an optional `timezone`. By default it returns the current quarter's and current week's objectives in that time zone, with Monday weeks. `resources/list` SHALL expose `opentodo://objectives` built from the same read. Each result SHALL carry `id`, `period`, `position`, `done` and `done_at`, with the `title` inside the untrusted-text marking. Deleted objectives SHALL be excluded. The tool SHALL write nothing and reflect only data devices have synced. Objectives SHALL be written only by the write tools of "Objectives, frames and slots through MCP". An invalid `period` SHALL be a `-32602` error naming the argument.

#### Scenario: Current objectives
- **WHEN** an assistant calls `list_objectives` with `timezone: "Europe/Rome"` on 2026-10-28
- **THEN** the result lists the open and done objectives of `2026-Q4` and `2026-W44`, titles marked as untrusted text

#### Scenario: Invalid period
- **WHEN** an assistant calls `list_objectives` with `period: "Q4"`
- **THEN** the response is a `-32602` error naming `period`
