# event-linked-tasks Specification

## Purpose
Lets a task be tied to an event of a calendar the server stores (a calendar feed or a connected calendar), so that the server moves the task by as much as the event moves, and lets the person add, align and unlink such tasks from the event's details and the task panel.

## Requirements

### Requirement: A task can be linked to a calendar event
A task SHALL hold at most one link to an event of a calendar the server reads (a calendar subscription or a calendar of a connection), as two fields written through the operation log: `event_link`, the event's link id served by the server with each cached event, which stays the same when the event or one occurrence of a repeating event moves; and `event_at`, the event's start as wall time (`YYYY-MM-DD` for an all-day event, `YYYY-MM-DDTHH:MM` otherwise) when the task's dates were last aligned with it. Linking and unlinking SHALL work offline and converge per field by last-writer-wins. The server SHALL reject a malformed `event_at`. Events of calendars only on a device SHALL have no link id.

#### Scenario: Link from the event
- **WHEN** a user opens "Meeting with Marco" (Thursday 14:00) in Week and adds the task "Prepare the slides" from its popover
- **THEN** a task due Thursday exists with that event's link and `event_at` "…T14:00", and the popover lists it under Tasks

#### Scenario: Offline link
- **WHEN** a device without a connection links a task to a cached event
- **THEN** the task shows the event at once and the link reaches the server and the other devices on the next sync

#### Scenario: Malformed anchor
- **WHEN** a client sends an op setting `event_at` to "Thursday"
- **THEN** the op is rejected as invalid and nothing is stored

### Requirement: A linked task follows its event
When the server stores a calendar's events and a live, not repeating task with a do-on date is linked to an occurrence whose start differs from the task's `event_at`, the server SHALL move the task's do-on date, its time when both the task and the event have one, and its dated start by the same amount, and set `event_at` to the new start, through the operation log as the user who can see the task, under a reserved device that history names "a calendar event". A done, deleted or repeating task SHALL not move. A task whose event is not among the stored events SHALL not change. Storing the same events again SHALL write nothing.

#### Scenario: The meeting moves a day later
- **WHEN** "Prepare the slides" is due Wednesday, linked to "Meeting with Marco" on Thursday, and the meeting is moved to Friday in the user's calendar
- **THEN** after the next read of that calendar the task is due Thursday, and its history shows the change from a calendar event

#### Scenario: Time moves with the event
- **WHEN** a task due Thursday 13:30 is linked to an event at 14:00 that moves to 16:00 the same day
- **THEN** the task is due Thursday 15:30

#### Scenario: Event deleted
- **WHEN** the linked event is deleted in the calendar
- **THEN** the task keeps its date and its panel says "Event not found"

#### Scenario: Done task
- **WHEN** the linked task is done and the event moves
- **THEN** the task is not changed

#### Scenario: Read-only member
- **WHEN** the only user who sees both the calendar and a shared task cannot edit that task
- **THEN** nothing is written and the calendar is still stored

### Requirement: Linking in the app
The event popover of Day, Week, Month and Today SHALL list the tasks linked to the event and offer "Add task", which creates a task due on the event's day, already linked, in the workspace's Inbox. The task panel SHALL show an "Event" line for a linked task with the event's name and time (or "Event not found"), a "Same day" / "Day before" choice that sets the do-on date relative to the event, and "Unlink", which clears both fields. All of it SHALL be reachable by keyboard.

#### Scenario: Day before
- **WHEN** a user picks "Day before" on a task linked to a Thursday event
- **THEN** the task is due Wednesday and still linked

#### Scenario: Unlink
- **WHEN** a user picks "Unlink"
- **THEN** the task keeps its date, the Event line disappears and later moves of the event do not change it

### Requirement: Link an existing task to an event
While the person types under an event's Tasks, the event SHALL offer up to five open tasks that match and are not habits nor already linked to it. Choosing one SHALL link it to the event and move it to the event's day, keeping its time; Enter SHALL still add a new task.

#### Scenario: Link a task that exists
- **WHEN** the person types "agenda" under a meeting's Tasks and chooses "Print the agenda", due on 1 December at 09:30
- **THEN** the task follows the meeting, due on the meeting's day at 09:30, and the event lists it
