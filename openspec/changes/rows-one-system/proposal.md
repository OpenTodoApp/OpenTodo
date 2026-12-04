# Proposal

## Why

Interface rule 6 says every task row comes from `TaskRow`, with three metadata styles, and every list starts at one left edge. A review of the lists at 1280 and 390 px found the rule broken in eight places:

- Every Inbox row carries a second line, "+ Added · just now". It doubles the row, repeats on every row and makes the Inbox unlike every other list. When a task was created is already in its History.
- Titles start 28 px after the checkbox in the Inbox but about 88 px in Today and in a project, because the time column keeps its width on rows without a time: one timed task moves every title of the list, and a subtask's title stands a time column away from its checkbox.
- A project's group bar is tinted in the project's colour, the Inbox's is neutral; at 390 px the project group is a tinted strip pushed in about 36 px while the Inbox group is a bare heading, so two groups of one screen start at different edges.
- Under a project's group in Anytime (and Assigned, Someday, a label's view) every row repeats the project chip the bar already names.
- The Trash draws each item as a raised card with its own Restore and red Delete permanently, which wrap under the row at 390 px, and Empty Trash as a red button.
- Completed counts its groups as "1 done" at the right instead of the count pill, and puts a search field where every other list has its quick add.
- The Week's day heads read "0m / 8h +1?", which nobody can decode, and a slot block cuts its name to "Ad…" to keep a "0 of 0 done" count whole.
- The Plan's title wraps on a phone: "Next 14 days · 3 Dec – 16 / Dec".

## What Changes

- **Inbox rows are one line.** The source line goes; the origin item stands at the row's end, as in every list.
- **The time takes room only where there is one.** A row without a time starts its title after its checkbox in every list, where the group bar's label starts; timed rows keep one column for their times. Subtask indentation stays one checkbox and its gap per level, so the checkbox-to-title gap is the same at every level. Add lines start where untimed titles start.
- **One neutral group bar.** A project's group keeps its icon but loses its tint, in lists and on boards; on a phone every group is the same quiet heading at the same edge. A coloured section keeps its tint (the user chose that colour).
- **A row leaves out what its heading states.** Project groups in Anytime, Assigned, Someday and a label's view imply the project, as Today and saved views grouped by project already do.
- **Trash rows are list rows.** Mark, title, one muted line; Restore and Delete permanently in the row's menu (hover or focus with a pointer, always shown on touch); Empty Trash in the page's More actions.
- **Completed uses the count pill** and moves its search to a Search button in the header, beside the display options.
- **The Week names its days only**, in the grid and the phone agenda; the Day view and the Plan's bar keep the load. A tall task block shows as many lines of its title as fit; a slot keeps its name before its count.
- **The Plan's title is "Next 14 days"** (from today) or the dates alone (elsewhere).

Out of scope:
- The phone's own row components in `web/src/phone` (the phone change owns them).
- Page headers (`header-diet`) and the navigation of Next, Waiting, Assigned and Someday (`fewer-destinations`).
- Section tints, which are a user's choice.

No ROADMAP item: this is interface review work under the principle "Calm by default". No **BREAKING** change: no environment variable, no op or API change.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-list-presentation`: One row anatomy, Metadata language, Group headers, Time column and The title comes first on a narrow row change; Project group headers take the project's colour is removed.
- `inbox-triage`: Inbox source lines is removed.
- `web-app`: Completed logbook (count pill, search in the header).
- `trash-and-history`: Trash view (list rows, row menu, Empty Trash in the menu).
- `time-blocking`: Overlap and capacity (no load in the Week's heads), Short blocks never cover each other (titles and slot names).

## Impact

- `web/src/app/TaskRow.tsx`, `task-list/` (rows, add lines, group headers), `lib/listGroups.ts`, `lib/taskSource.ts` (removed), `app/projectHue.ts` (removed), `views/ViewResults.tsx`, `TrashView.tsx`, `completed/CompletedBar.tsx`, `calendar/DayColumn.tsx`, `calendar/SlotBlock.tsx`, `calendar/WeekAgenda.tsx`, `PlanView.tsx`, `index.css`, the locale catalogs (removed strings), stories and tests.
- Docs: `docs/interface-guide.md`, `docs/views.md` and the pages that describe the Inbox's source line, the Trash and Completed.
