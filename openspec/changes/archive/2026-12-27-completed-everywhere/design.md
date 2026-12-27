# Design

## The proposals

Drawn in the workbench as `Proposals/completed-everywhere` at 1280 and 390 px, light and dark, for the Inbox, a project and Display options. **A Always there**: every list ends with a folded Completed group. **B One line**: hidden, and every list ends with "n completed · Show". The maintainer went ahead with the recommended one, **A**, on 2026-12-27.

A over B: the person who left did not know there was something to turn on. A folded heading with a count is the same size as B's line and needs one click instead of two.

## D1. One synced choice per list

String registers, `shown` or `hidden`; empty or unknown reads as the default and is never rewritten:

| List | Field |
| --- | --- |
| Project (list and board) | `project_prefs.completed` |
| Label | `label.completed` |
| Inbox, Upcoming, Anytime, Someday, Assigned to me | `user_prefs.inbox_done`, `upcoming_done`, `anytime_done`, `someday_done`, `assigned_done` |
| Every place | `user_prefs.place_done` |
| Today | `user_prefs.today_done`, which exists |

`project_prefs.completed_in_place` is `on` or `off`. Two devices changing the same choice offline converge by the greater timestamp, as every register. Places share one field because a place is account data without a preferences row of its own. The values are settings, so an encrypted account's server can read them, as it can the other display options.

Rejected: keeping the choice on the device, because a person who hides or shows them expects their phone to follow.

## D2. Shown unless hidden

The default changes for lists, and for Today in Simple lists, where Done today appears with the first task completed: the empty heading, home of **Log a win**, stays with the method modes. The board's Completed column stays hidden until chosen: a folded strip there takes width from the columns, not a line at the end.

## D3. Projects

The two items leave the Project menu for Display options. The device's old values (`list-completed:<id>`, `list-completed-in-place:<id>`) are read only while no synced choice exists, and never written or migrated: a device that hid them keeps hiding them, and opening a project writes nothing. "n completed tasks hidden by display options · Show" stays in a project that hides them, and writes the synced choice. Reusable lists always show their ticked items and offer no choice.

## D4. Which tasks, and in which order

A completed task belongs to a list when the same task, open, would. The one test per list is the one its open tasks use, so the two cannot drift. Skipped occurrences, deleted tasks and archived projects are out; of a repeating task only the latest occurrence is in. Upcoming leaves out what Today would hold. The duration and query filters narrow the group as they narrow the list.

Labels, the Inbox and projects follow their Order by, newest first under manual order; the others are newest first. The result is patched after each change (`patchCompletedForView`) and worked out in full when a repeating task changes.

Nothing about the group is stored but whether it is open, per list and device.

## Data model

Ten additive string fields; the op-log keeps last-writer-wins per field. An older client ignores them and keeps them.

## Interface budget

One row in a panel that exists, one folded heading at the end of a list that has completed tasks. Two items leave the Project menu. No new row above the first task, sidebar destination, scroll region or shortcut.

## Risks

- A person used to a clean end of list sees one more line: Hide is one choice, per list, on every device.
- Accounts with many completed tasks: the group is folded, its rows are drawn only when open, and it follows changes instead of being worked out again.
