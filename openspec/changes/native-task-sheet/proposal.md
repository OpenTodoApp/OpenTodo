# Proposal

## Why

An iPhone user who lives in the app and its widgets called it clunky (#3746). The two things done most often are the slowest: a tap on a native row opens the web task page, which slides in only once the page has drawn it, and Schedule… opens the web date sheet over the native list. Other apps answer both with a sheet that is there at once. pixari chose variant A, "Foglio rapido", of three prototypes (canvas "iPhone più veloce: aprire e datare un'attività", 2026-12-27): a native half-height sheet over the list.

## What Changes

- With Native screens on, a tap on a row of a native list on iPhone opens a native sheet over the list at once: the title (editable), When with Today, Tomorrow, Next week and No date in one tap and Choose… for the web date sheet, Project (the web project picker) and Priority (a native menu), and Open details, which opens the task page as today.
- Swiping a row left (Schedule…) opens the same sheet.
- The web app computes the sheet as a channel view, `task-sheet`, from the task; every change is an existing `task` intent, plus `rename` for the title. No task semantics in Swift.
- A web app without the view, a locked account or a task that is gone: the row opens the task page as before.

Out of scope: Android (it keeps the task page; follow-up), iPad and the tablet layout (a task already opens in the floating panel), reminders, labels and other facts in the sheet (they stay in Open details), any web screen. No op field, route, setting, environment variable or dependency.

Roadmap: none (an enhancement of the native screens); GitHub issue #3746.

## Capabilities

### Modified Capabilities

- `native-surfaces`

## Impact

Contract `mobile/contract/schema/channel.json` (view `task-sheet`, `ShellTaskSheet`, `ShellTaskRef`, optional `selected` on `ShellRowAction`, optional `title` on `ShellTaskIntent`) and the generated files; web `app/surfaces/taskSheetView.ts`, `app/ShellChannelHost.tsx`, `lib/intents/tasks.ts`; iOS `Surfaces/List/TaskSheet.swift`, `Surfaces/List/ListSurface.swift`, `Frame/FrameController.swift`.
