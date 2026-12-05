# Done on the in-app reminder card

## Why

The reminder that appears in the corner of the app offered Snooze and Dismiss but not Done, which system notifications already have; completing the task meant opening it first (GitHub issue #2467).

## What Changes

- The in-app reminder card offers **Done** first, in its wide and compact forms. It completes the task through the app's own completion, the same as Done on a system notification (a repeating task records the occurrence and moves on), and closes the card. A newly arrived card still puts the keyboard focus on Snooze, so a stray Enter never completes a task.

Not **BREAKING**.

ROADMAP: not on the roadmap; GitHub issue #2467.

## Capabilities

### Modified Capabilities

- `reminders`: ADDED "Done on the in-app reminder card".
