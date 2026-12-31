# Proposal

## Why

Since 1.24.0 the iOS and Android apps open the native screens by default (`native-default`). In those screens a hold and a move reorders tasks only in Today: Upcoming, the Inbox, a project in its List layout and a label take no drag, because `native-lists-android` left "reordering these lists stays in the web list". That was right while the web list was the default; now people who planned their days by dragging in Upcoming lost it, while the web app and the PWA still do it (issue #3356).

## What Changes

- **The native lists reorder by a drag where the web list does.** The `list` view marks as reorderable the sections a drag reorders in the web list: Upcoming's days of the day order, a label's groups, and the Inbox's and an editable project's own sections (not a sub-project's block, a section's Later group or Completed).
- **The drop is written as the web list's drop.** The shell sends the `reorder` intent with the list's `route` (the field `fold` already carries). The web app writes Upcoming's day order (the one Today shares), a label's own order, or the task positions of the Inbox and a project; in those a task keeps its parent and goes beside a sibling, and a list sorted otherwise switches to manual order first, as on the web. A drop that names no sibling or a task outside the order writes nothing, and the row goes back.
- **Only for shells that send the route.** The shells list a new capability, `list-reorder`; for an older app the lists stay as they are now, so its drag is never sent to Today by mistake.

Not **BREAKING**: no op field, entity, route, setting, env var or dependency. The bridge contract gains one capability value and a wider description of `route`, both additive.

Out of scope: a sideways gesture that makes a task a subtask; dragging a task to another day, part, section or project (a hold's Schedule and Move to project do that); reordering a board or a timeline.

Roadmap: a row under "One engine, native screens" ([ROADMAP.md](../../../ROADMAP.md)).

## Capabilities

### Modified Capabilities

- `native-surfaces`: "Native lists on Android" no longer leaves reordering to the web list; a new requirement "Native lists reorder by a drag" for Android and iPhone.

## Impact

- Contract: `mobile/contract/schema/shell.json` (`list-reorder`), `channel.json` (`route` on `reorder`), generated files.
- Web: `web/src/app/surfaces/useListView.ts`, `ListViewHost.tsx`, `ShellChannelHost.tsx`, `web/src/lib/intents/tasks.ts`, new `web/src/lib/listReorder.ts` (its own chunk).
- Android: `Bridge.kt` (capability), `surfaces/list/ListSurface.kt` (route on `reorder`). iOS: `Bridge.swift`, `Surfaces/List/ListSurface.swift`.
- No server, sync or schema change.
