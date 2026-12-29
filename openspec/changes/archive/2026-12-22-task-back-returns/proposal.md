## Why

Back on a task's page does not always return to where the task was opened. From the apps' native Today it goes to the task's project; from the Today widget it goes to the Inbox. In both the page never learned which list it came from. A page reloaded by the phone (iOS drops the page of an app left in the background) forgets it too.

## What Changes

- A task opened from a native list remembers that list, as one opened from the web list does.
- A task opened from a widget's row opens over the widget's own list: Today, Upcoming, Inbox, or the chosen project or saved view.
- A reloaded task page still goes back to the list it was opened from.

One rule, no setting: Back returns to where the task was opened. A setting would keep the surprise and add a choice.

## Out of scope

- A reminder, a notification and the command palette still go back to the task's own list.
- `opentodo://task/<id>` and `/?task=<id>` work as before.

## Impact

- `web/src/app/taskTrail.ts`, `ShellChannelHost.tsx`; the iOS widgets and `AppModel`; the Android widgets. No op, API or bridge schema change; no row in `ROADMAP.md`.
