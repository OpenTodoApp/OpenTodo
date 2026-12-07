# Reminders on missed occurrence days

## Why

A repeating task or a habit that is not completed or skipped on its day stays on that day: the series moves on only when it is completed or skipped. Its relative reminder fired on that day and never again, so a missed day silenced the task for good (GitHub issue #2428). For habits this broke the guide's promise of a reminder "on each of its days"; for repeating tasks people expect a reminder every time the task comes around, finished the time before or not.

## What Changes

- A relative reminder of an open repeating task (a series with a calendar rule, habits included) fires again on each later occurrence day of its rule that the series passes while open, at the same offset from that day's due time, until the task is completed or skipped.
- Nothing is stored or written for it. Every device's in-app watcher and the server's push scheduler derive the firing time from the rule, the due and the offset. A delivery or a dismissal at or after that time answers it, so it fires once per occurrence day.
- The recurrence calculators gain `Latest` / `latestOccurrence`: the last occurrence strictly after the due date and on or before a date, without catch-up, pinned by shared vectors.
- The server's scheduler wakes for the next repeat (`NextDue`).

Not **BREAKING**: no field, no route, no setting.

Out of scope: absolute and deadline reminders (fixed instants), rules repeating after completion (their next day depends on a completion), occurrence records, and catching up more than the latest missed day (one reminder, not one per missed day).

ROADMAP: not on the roadmap; GitHub issue #2428.

## Capabilities

### Modified Capabilities

- `reminders`: ADDED "Reminders on missed occurrence days".
- `recurring-tasks`: ADDED "Latest occurrence without catch-up".
