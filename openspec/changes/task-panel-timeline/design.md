# Design

## Context

`ConversationTabs.tsx` builds four tabs, on the docked panel (`TaskDetail`), the task page (`TaskPageView`) and the phone (`PhoneTaskPage`):

| Tab | Component | Data |
| --- | --- | --- |
| Comments | `CommentsTab` | local `comments` (Dexie), oldest first, composer in the panel footer |
| Activity | `ActivityTab` | local `activity` via `useTaskActivity`, newest first, grouped runs, comment events as one line; "Load older" from `GET /api/v1/tasks/{id}/activity` |
| History | `HistoryTab`, lazy | `GET /api/v1/tasks/{id}/history`, read live, never cached; offline says it needs a connection; restore |
| Time | `TimeTab` | local `timeEntries` |

The chosen tab is in `localStorage` `ot.taskTab`. `openTaskOnTab(id, tab)` is used by Statistics. Time tracking off falls back to Comments.

The panel's facets come from `facetsOf` (`lib/facets.ts`) through `Facets.tsx`. The How line is priority (a faint "Priority" when unset), estimate, energy, then labels as chips. The page uses `TaskFacts`, which already gives labels their own group.

Activity and History both come from the op log, both show old and new values, and both group bursts. Activity alone works offline and carries comment and time events. History alone has lost writes, device labels and restore.

## Goals / Non-Goals

**Goals:** one place to read what happened to a task; the rare tools (restore, time entries) one step away but out of the way; labels apart from priority.

**Non-goals:** a server-side merged feed; storing history on the device; changing what any record holds; the panel's order (proposal, Out of scope); the page's facts column, which keeps its groups.

## Decisions

**D1. The timeline is built on the device from what is already there.** `TaskTimeline` merges the live `comments` and `activity` queries by time, oldest first. Comment threads render with `CommentsTab`'s thread component. Change runs render with `ActivityTab`'s run component, after dropping `comment` events whose comment is in the thread list. The creation event is first. "Show older" at the top calls the existing `fetchActivity` page, and anchors the scroll on the first visible entry so nothing in view moves. No server change: the server already serves both, and the timeline is the same offline as the two tabs were.

Alternatives considered:
- A server endpoint that merges comments, activity and history: a new route and auth surface, and still no offline history.
- Keep Activity and Comments as tabs and only move History and Time: halves the problem, but the duplicate "Bob commented" lines that open another tab stay.

**D2. Oldest first, ending at the composer.** Comments were oldest first with the composer under the newest, and Activity was newest first. One list has to pick one order. The composer decides: a conversation reads down to where one writes, as in GitHub, Linear and every chat. Changes therefore follow the comments' order. A long-lived task opens the panel at its top as before, and the timeline's end is one Page Down or `Shift+C` away.

**D3. A filter, not tabs.** "Activity" as the heading, then a `SegmentedControl` with All and Comments (with the count), remembered on the device (`ot.taskTimeline`). The heading and filter take the place and the pinned behaviour of the old tab bar, so "Conversation tabs stay reachable" carries over as "Timeline filter". A third option, Changes only, was left out: it is the old Activity without comments, and nobody asked for it. It can be added without a spec change to the rest.

**D4. Version history and Time entries are dialogs from the task.** `TaskActionsMenu` gets Version history and, while time tracking is on, Time entries. Each opens `Dialog` (centred from 768 px, `placement="bottom"` on a phone) holding the existing `HistoryTab` or `TimeTab` unchanged inside. History stays lazy. Time entries also opens from the How line's tracked part. `openTaskOnTab(id, 'time')` becomes `openTaskTime(id)`, which opens the task and then the dialog, for Statistics. `Shift+C` closes either dialog before it focuses the composer.

Alternatives considered:
- History as a filter of the timeline: it needs the network, so the timeline would change with the connection.
- Restore on each change line: the history's versions and the activity's runs are grouped differently (5 and 10 minutes), so a line would restore something other than what it shows.

**D5. The facets.** `facetsOf` moves labels into a `labels` facet. `Facets.tsx` draws it as its own line with the `tag` icon, after How, only when the task has a label; Add offers Labels otherwise, as it does for Who's parts. How gets a `tracked` part from `useTaskEntries` (the occurrence total of `time-tracking` "Tracked time of a repeating task"), shown while time tracking is on and the total is above zero or an entry runs. It reads like the row chip and is a button that opens Time entries. Energy stays where it is on the How line.

**D6. The remembered tab.** `ot.taskTab` is read once on load: `comments` sets the Comments filter, and anything else leaves All. It is then removed. Nothing synced is involved.

**D7. Data model, budget, size.** No op field, no route, no server change; nothing written that was not before; `ot.taskTab` is replaced by `ot.taskTimeline` in device storage. No dependency: image size and memory unchanged. History stays in its lazy chunk and the dialogs add no chunk (`scripts/bundle-budget.mjs`). Interface budget:
- The panel loses its tab row and gains a heading row with the filter in its place: the same chrome.
- Task properties shown by default on an empty task do not grow: the Labels line shows only with a label, and the tracked part only with time (`MAX_EMPTY_TASK_ITEMS` 7; `budget.test.tsx` still checks the page's facts).
- The panel stays one scroll region; dialogs are overlays.
- No new shortcut (`Shift+C` and `y` keep their meaning).

## Risks / Trade-offs

- **A task with many changes buries a short conversation.** → The Comments filter, remembered per device; runs are one line each and fold bursts.
- **Activity newest-first readers lose their order.** → The end of the timeline is the newest, one key (`Shift+C`, End) away; recorded for the trial.
- **History is less visible.** → It is used to restore, which is rare. It keeps its place in the task's menu and in the `?` sheet's command list, and the palette's "Version history" command opens it for the selected task.
- **Two changes touch the panel.** → `click-selects-title`'s "Task details in a side panel" names the Comments tab in two scenarios. This change lands after it archives and then modifies that requirement (tasks 6.1).
- **A larger test surface.** → About twenty test files move with the components. The tab tests are rewritten as timeline, dialog and facet tests, not deleted (tasks 2 to 4).

## Migration Plan

One pull request after `click-selects-title` archives. No data migration; `ot.taskTab` is read once and removed (D6). Reverting is reverting the commits; a device then starts on Comments, as a new device does.
