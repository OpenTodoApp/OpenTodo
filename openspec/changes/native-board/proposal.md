# Proposal

## Why

On the iPhone with Native screens on, a project in its List layout is native, but the same project in its Board layout leaves the native frame for the web page. Moving between List and Board on a phone changes how the whole screen feels, and the board is where many people plan a project. pixari asked for as many native parts as make sense (rented Mac day, 30 Dec 2026).

## What Changes

- With Native screens on, a project in its Board layout on the iPhone is drawn natively: its columns side by side, each most of the screen wide and snapping, with the column's name, its count, its menu and its add, and its cards as native rows.
- A card behaves as a native row: its circle completes it with Undo, a tap opens its quick sheet, a hold shows its actions.
- The header's menu offers List, Timeline and Calendar.
- The web app sends a board as the `list` view with `board` set, its columns as the sections, only to a shell that lists the `board-native` capability. The columns are the web board's: by section, by request status or by assignee, Completed last when shown.
- A shell without the capability: the board shows as the web page, as before.

- A card held and dragged onto another column of sections moves there.

Out of scope: reordering cards inside a column, dragging onto a column by status or assignee, folding columns, Android (follow-up), iPad's multi-column layout beyond what the same view draws. No op field, route, setting, environment variable or dependency.

Roadmap: none (an enhancement of the native screens).

## Capabilities

### Modified Capabilities

- `native-surfaces`

## Impact

Contract `mobile/contract/schema/channel.json` (`ShellListView.board`) and `shell.json` (`board-native`), under `x-since` 6, and the generated files; fixture `list-board-native.json`; web `app/surfaces/listView.ts`, `app/surfaces/useListView.ts`, `app/boardShared.ts`; iOS `Surfaces/List/BoardColumns.swift`, `Surfaces/List/ListScreen.swift`, `Bridge.swift`.
