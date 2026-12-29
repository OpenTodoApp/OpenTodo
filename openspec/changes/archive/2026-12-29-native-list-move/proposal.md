# Proposal

## Why

Since 1.24.0 the iOS and Android apps open the native screens by default (`native-default`). `native-list-reorder` brought back the drag that reorders a row within its own section, but a row still cannot leave it: in the native Upcoming a task no longer moves to another day by dragging (#3363), nor to a part of the day (#3369); Today grouped by Project no longer moves a task into another project's group (#3370); a project and the Inbox no longer move a task into another section (#3371) or onto a section heading (#3410). The web list still does all of these, and people who planned with them lost them.

## What Changes

- **A drag carries a row into another section where the web list's drag does.** The `list` and `today` views mark with `across` the sections a row may be dragged into from another such section: Upcoming's days, Today's parts of the day (with day parts on) or projects' groups (grouped by Project, a project the person may edit), and the Inbox's and an editable project's own sections. A label's groups, Earlier, Completed, a section's Later group and a sub-project's block keep their rows.
- **The shells draw those sections as one run.** On iPhone the headings and rows of consecutive `across` sections are one list run where only the rows lift; on Android the hold-and-move steps through headings too. A row lands in the section of the nearest heading or row above it; above the run's first heading it goes back.
- **The drop is written as the web list's drop.** The `reorder` intent names the section the row landed in (with the rows now above and below it, or neither in a section it is alone in). The web app writes: another day (and part) of Upcoming at the line in the day order, as the drop line writes it (`day-manual-order` D2, `upcoming-drag`); another part of Today the same way; another project's group of Today as `view-project-drops`; another section of the Inbox or a project as a drop on its heading, at the place beside its new top-level neighbour (a subtask leaves its parent). Each is one step with Undo; a refused drop writes nothing and the row goes back.
- **Only between shells and web apps that know it.** The shells list a new capability, `list-move`; the web app marks `across` only for them, and a shell draws runs only where the view marks them.

Not **BREAKING**: no op field, entity, route, setting, env var or dependency. The bridge contract gains one capability value, one optional section field and a wider description of `section` on `reorder`, all additive.

- **Make subtask and Move out from the row's menu** (#3373). A touch list has no sideways drag, so the row menu of a tree list (the Inbox, a project) offers "Make subtask of “…”" (the task above it at the same level, as Tab) and "Move out of “…”" (its parent, as Shift+Tab), one step with Undo. The native row reaches them through More actions… (`native-row-menu`), and the web row has them too.

Out of scope: dragging several selected tasks together (#3372). The native lists' menu already has Select, which opens the web list's selection, where the ticked tasks are dragged together or moved, scheduled and changed at once; a native selection mode is a larger change of its own.

Roadmap: a row under "One engine, native screens" ([ROADMAP.md](../../../ROADMAP.md)).

## Capabilities

### Modified Capabilities

- `native-surfaces`: a new requirement "Native lists move a row into another section by a drag" for Android and iPhone.
- `task-list-presentation`: a new requirement "A row's menu nests and un-nests the task".

## Impact

- Contract: `mobile/contract/schema/shell.json` (`list-move`), `channel.json` (`across` on `ShellListSection`, `section` on `reorder`), generated files.
- Web: `web/src/lib/listReorder.ts` (`dropInDayGroup`, `dropInProjectGroup`, `dropInSection`), `web/src/app/surfaces/useListView.ts`, `useTodayView.ts`, `TodayViewHost.tsx`, `listParts.ts`, `todayView.ts`, `web/src/app/ShellChannelHost.tsx`, `web/src/lib/intents/tasks.ts`.
- iOS: `Bridge.swift`, `Surfaces/List/ListModel.swift` (`ListBlock.span`, `landed`, rows carried until the view agrees), `ListScreen.swift`, `ListSurface.swift`. Android: `Bridge.kt`, `surfaces/list/ListModel.kt` (`landed`, carried rows), `ListScreen.kt`, `ListSurface.kt`.
- Web row menu: `web/src/app/bulk/BulkActions.tsx` (`nestItems`), `web/src/app/task-list/useListScreen.tsx` (`useListNest`), two strings in every locale.
- No server, sync or schema change.
