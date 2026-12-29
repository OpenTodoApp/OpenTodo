# Proposal

## Why

Since 1.24.0 the iOS and Android apps draw Today, Upcoming, the Inbox, projects and labels natively by default (`native-default`). A hold on a native row shows five actions (complete, schedule, the three priorities, move, delete), while the web row's menu has about twenty: Edit, Add subtask, Today and Tomorrow, Reorder up and down, Deadline, Day part, Energy, Labels, Assign, Blocked by, Move to section, Duplicate, Copy subtasks, Make habit, Start focus and Why here. Without Move up and Move down a person who cannot drag has no way to change a task's place (issues #3362, #3366 and their children).

## What Changes

- **The hold menu gains the quick actions.** A native row's actions are, in order: Complete, Schedule…, Today (unless the task is due today), Tomorrow (unless due tomorrow), the three priorities, Move up and Move down (where the list reorders by a drag), Move to project…, More actions… and Delete. A completed row has Reopen, More actions… and Delete. At most twelve, the contract's limit.
- **More actions opens the web row's own menu.** It is the intent `row-menu`; the web app opens the phone row's menu for that task over the native list, with every item it has on the web (Edit, Add subtask, Reorder, Deadline, Day part, Energy, Labels, Assign, Blocked by, Move to section, Duplicate, Copy subtasks, Make habit, Start focus, Why here…). The native screen steps aside while it is open, as for any web sheet.
- **Move up and Move down** are the intents `move-up` and `move-down` with the list's `route` (none for Today). They write the same order a drag writes (`native-list-reorder`): Today's and Upcoming's day order, a label's order, or the task positions of the Inbox and a project; at the edge of its section the task stays and the shell is told why.

Not **BREAKING**: `ShellTaskIntent.action` is already a free string and the actions list keeps within its twelve items; no op field, entity, route, setting, env var or dependency. An older app shows the new items and sends their intents, which the web app answers.

Out of scope: dragging a task to another day, part, section or project (#3363); the row's details (#3367); the lists' own menus (#3364, #3365, #3368).

Roadmap: a row under "One engine, native screens" ([ROADMAP.md](../../../ROADMAP.md)).

## Capabilities

### Modified Capabilities

- `native-surfaces`: a new requirement "A native row's hold menu offers the web row's actions".

## Impact

- Web: `web/src/app/surfaces/listParts.ts` (row actions), `useListView.ts`, `useTodayView.ts`, `ListViewHost.tsx`, `TodayViewHost.tsx`, `ShellChannelHost.tsx`, `web/src/lib/intents/tasks.ts` (`move-up`, `move-down`, `row-menu`), `web/src/lib/listReorder.ts` (`stepInList`), `web/src/lib/surfaceRequests.ts` (row menu request), `web/src/phone/screens/PhoneList.tsx` (opens the menu).
- Contract fixtures regenerated; no schema change. No Swift or Kotlin change.
