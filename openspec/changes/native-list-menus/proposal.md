# Proposal

## Why

Since 1.24.0 the iOS and Android apps open the native screens by default (`native-default`, #3204). Their header menus hold a few items (Select, Display options, calendar events, a project's layouts), while the web lists' menus hold many more: a project's own menu (edit, share, archive, delete, duplicate, save as template, fields, Desk, billable, move to workspace, reusable list, Add a note), a label's menu, the Inbox's menu, Today's and Upcoming's items (Show on a display, the briefing, tasks assigned to others, parts of the day, the closed list, Replan, Away, Show hidden events, Brief me, Start with Today, projected occurrences) and Filter…. A section heading has no menu at all, and there is no way to add a section. People who used them in the web list lost them (#3364, #3365, #3368 and the issues they list).

## What Changes

- **More options ends every native list's menu.** It opens the web list's own menu over the native screen, the one the phone list shows with Native screens off, so every item of it is one tap away, now and when the web menu gains items.
- **Today's menu offers Display options**, as the other native lists do.
- **A section heading has a menu button** (•••) that opens the web section's menu (Rename, Appearance, Move, Move to project, Archive, Turn into task, Delete) over the list, where the person can edit the project.
- **A project's menu offers Add a section**, which opens the web list's new-section field.
- **The native list steps aside while the person types in the web list** (a Rename, a new section, a project's note), as it does while a sheet or a menu is open.

Older apps: the menu items and their intents are new `task` actions, which a shell sends back as they came, so More options and Add a section work in the apps already installed once the server is updated. The section button needs the new app; an older app ignores the field.

Not **BREAKING**: no op field, entity, route, setting, env var or dependency. The bridge contract gains one optional field (`ShellListSection.menu`) and a wider description of `action`, both additive.

Out of scope: drawing the web menus' items natively one by one; dragging a task onto a section heading (#3410); the row's hold menu (another change).

Roadmap: a row under "One engine, native screens" ([ROADMAP.md](../../../ROADMAP.md)).

## Capabilities

### Modified Capabilities

- `native-surfaces`: new requirement "Native lists keep the web lists' menus".

## Impact

- Contract: `mobile/contract/schema/channel.json` (`ShellListSection.menu`, `action` words), generated files.
- Web: `web/src/app/surfaces/listParts.ts`, `listView.ts`, `todayView.ts`, `useListView.ts`, `ShellChannelHost.tsx`, `web/src/lib/intents/tasks.ts`, `web/src/lib/surfaceRequests.ts`, `web/src/ui/patterns/PageHeader.tsx`, `web/src/app/Sections.tsx`.
- Android: `surfaces/list/TodayParts.kt`, `ListScreen.kt`. iOS: `Surfaces/List/TodayParts.swift`.
- No server, sync or schema change.
