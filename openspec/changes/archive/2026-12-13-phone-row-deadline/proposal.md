## Why

On a phone a task row shows one line of facts: when, subtasks, repeat, project, labels. The deadline is not among them, so a task with a deadline looks like any other in Today, Upcoming and every list, and the only way to see it is to open each task (#2244). The desktop row shows it beside the date.

## What Changes

- A phone task row shows the task's deadline as a fact right after the date: an hourglass and the desktop row's words, the countdown (`3d`, `Today`, `2d over`) or, with deadlines as dates, the date. It reads in the danger colour once the deadline has come, has passed or falls before the task's date; muted otherwise.
- A screen reader hears "Deadline <date>, <countdown>", not only "3d".
- It follows the list's Show on rows (Deadline) and is never shown on a completed task.
- The row still keeps at most four facts, now in this order: when, deadline, subtasks, repeat, project, labels.
- The native list rows of the Android and iPhone apps read the same facts from the web app, so they show it too.

Out of scope: the warning tone for a deadline within seven days (the phone row keeps two tones, as the native widgets do), the deadline on the calendar rows (already shown on its day), any change to the desktop row.

Roadmap: none; a refinement of `phone-ui` rows.

## Capabilities

### New Capabilities

### Modified Capabilities
- `phone-ui`: the phone row's facts include the deadline.

## Impact

- Web: `web/src/phone/rowModel.tsx`, `web/src/phone/components/PhoneRow.tsx`, `web/src/phone/screens/PhoneTaskRow.tsx`, `web/src/app/surfaces/` (the native rows' input). No new op field, no migration, no new environment variable.
