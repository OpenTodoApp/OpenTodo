# Proposal

## Why

The Android **Quick add** widget and app-icon shortcut currently open quick add with no defaults (`/?add=`). People who work across multiple workspaces, projects or tags (or who bind a launcher gesture such as swipe-up to an "Add task" shortcut, as TickTick supports) have to switch workspaces or retype the same `#project`, `@label`, priority or due date every time they capture a task.

## What Changes

- The web app extends `publishWidget` with the account's **workspaces** (at most 50, names omitted while locked), **labels** (at most 200, with `workspaceId`, names omitted while locked), and each published project's `workspaceId`.
- The web app's `/?add=` shell address gains optional preset query parameters (`workspace`, `project`, `label` repeatable, `priority`, `due`) that switch to the chosen workspace (when known) and prefill the existing capture line with editable project, label, priority and due tokens, without saving anything until the user submits.
- On Android, **Quick add** (`QuickAddWidget`) becomes configurable per widget instance (`android:configure`, `reconfigurable`, resizable from 1×1 upward) with workspace, project, labels, priority, due date (None / Today / Tomorrow), optional prefill text and optional custom button label.
- A new launcher-bindable **Add task** shortcut activity (`QuickAddConfigActivity` with `ACTION_CREATE_SHORTCUT`) reuses the same configuration UI so Android launchers can bind gestures (e.g. swipe-up) or home-screen shortcuts to any configured quick-add preset.

Out of scope: iOS Quick Add presets (separate change using App Intents); saving tasks silently without opening the sheet (presets only prefill quick add). No `ROADMAP.md` item; extends the shipped Android Quick add widget (`native-shells`). Nothing is **BREAKING**: all new `publishWidget` fields and URL parameters are additive and optional.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: extends Quick add widget and adds configurable launcher shortcuts with workspace, project, label, priority and due prefill.

## Impact

- Contract: `mobile/contract/schema/widgets.json` (`ShellWidgetWorkspace`, `ShellWidgetLabel`, optional `workspaceId` on `ShellWidgetProject`, optional `workspaces` and `labels` on `ShellWidgetData`) and `mobile/contract/schema/channel.json` (the `quick-add-preset` intent prepares the same draft for native surfaces), with generated TS/Kotlin/Swift files.
- Web: `web/src/lib/shellPublish.ts`, `web/src/lib/shellActions.ts`, `web/src/app/QuickAddSheet.tsx`, plus unit tests and bridge fixtures.
- Android: `QuickAddPreset.kt`, `QuickAddConfigActivity.kt`, `QuickAddWidget` in `Widgets.kt`, `Prefs.kt`, layouts, XML metadata, strings in every locale and `AndroidManifest.xml`.
