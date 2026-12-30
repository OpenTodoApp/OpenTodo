## Why

Since 1.24.0 the iPhone and Android apps draw their lists natively, and Select in a native list's menu still swaps the list for the web one in selection mode (native-today-android D5). The web list drags ticked tasks together; the native lists move one row at a time. One of the native screens regressions grouped under #3363: #3372. The maintainer decided to build it in the native lists (Factory OT-1467, change OT-1487).

## What Changes

- **Selection on the native screen.** A shell that lists the new capability `list-select` gets `select` on the `today` and `list` views: the header's count (`{count} selected`), Done, and the bar's buttons (Complete, More actions…, Move to Trash). The menu's `select` item then opens the native selection instead of sending its intent: rows show a selection mark in place of the check, a tap ticks, swipes and the hold menu are off. The bar sends each button's intent with the ticked ids; More actions… is the `select` sheet with those ids, which ticks them in the web list's selection, where every other bulk action is. Back ends the selection on Android.
- **Ticked rows dragged together.** The web app marks `together` on the sections where the web list drags ticked rows together: the Inbox's and an editable project's own sections, and Upcoming's dated days. A hold on a ticked row of such a section lifts it; on release every ticked row gathers where it landed, beside the nearest unticked row, and shows there at once. The `reorder` intent then carries all the ticked ids with their section and the unticked rows above and below. The web app writes it as the web list's drag of ticked rows: one move with Undo beside the anchor (tasks that share the anchor's parent keep it, others go to the top level beside its top-level task) or last in an empty section; in Upcoming, a day drop that keeps each task's time. Tasks of several projects, a day they are already on, or no place write nothing, and the rows go back. Today and labels lift no ticked row, as on the web.
- **Contract, additive:** `list-select` in `ShellCapability`, `ShellListSelect` and `select` on `ShellListView`, `together` on `ShellListSection`, several `ids` on `reorder`. An older shell keeps the web selection; an older web app sends no `select`, so a newer shell sends the intent as before.

Out of scope: a range tick and Select all, the web selection bar's other actions drawn natively, a drag of ticked rows in Today and labels (the web list has none). No op field, entity, route, setting, environment variable or dependency: not **BREAKING**. Roadmap: a row under "One engine, native screens".

## Design

No new screen: the selection follows the platform's own pattern (a selection mark in the check's place, a count in the header with Done, a bar of actions) inside the native list, as the maintainer chose to build it in the native lists. The words and the actions are the web app's (`{count} selected`, Done, Complete, More actions…, Move to Trash), so the shells decide nothing about tasks. Interface budget: the header keeps one row; the bar replaces nothing and floats over the tab bar while selecting.

## Impact

- `mobile/contract/schema/shell.json`, `channel.json` and the generated TypeScript, Kotlin and Swift.
- Web: `web/src/app/surfaces/` (`listParts.ts`, `listView.ts`, `todayView.ts`, `useListView.ts`, `useTodayView.ts`, `ListViewHost.tsx`), `web/src/app/ShellChannelHost.tsx`, `web/src/lib/intents/tasks.ts`, `web/src/lib/listReorder.ts`, `web/src/lib/surfaceRequests.ts`, `web/src/phone/screens/PhoneList.tsx`.
- iOS: `Bridge.swift`, `Kit/TaskRow.swift`, `Kit/PriorityCircle.swift`, `Surfaces/List/ListModel.swift`, `ListSurface.swift`, `ListScreen.swift`, `TodayParts.swift`.
- Android: `Bridge.kt`, `kit/TaskRow.kt`, `kit/PriorityCircle.kt`, `surfaces/list/ListModel.kt`, `ListSurface.kt`, `ListScreen.kt`.
