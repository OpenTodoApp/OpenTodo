## Why

Five small requests make things people already do shorter, without a new screen or setting: Done today in a shared list counted other people's work (#4245), the tasks a task waits for could not be opened from it (#4151), Resurface had no way to throw a note away (#4167), the space switch needed aiming at the other space (#4087), and the Schedule sheet of Process the Inbox took no time (#4100).

## What Changes

- Done today on Today, and the phone's Today glance, count only the tasks the user completed when others completed tasks in shared lists.
- The Blocked-by editor lists the tasks this one waits for; a click opens one.
- Resurface gets Delete (Delete or Backspace): the note goes to the Trash, with Undo.
- With two spaces, a click on the chosen one in the space switch opens the other.
- The Schedule sheet's worded field reads a time ("tomorrow 3pm") and sets date and time together.

## Capabilities

### Modified Capabilities
- `today-closed-list`: Done today counts only the user's own completions.
- `notes-resurface`: a Delete decision.
- `inbox-triage`: a time in the scheduling sheet.
- `app-shell`: the two-space switch flips on any click.
- `task-dependencies`: blockers open from the Blocked-by editor.

## Impact

Web app only (`web/src`): no server, op schema, route or setting change. Two new strings in every catalog.
