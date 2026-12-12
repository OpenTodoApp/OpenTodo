# Native screens on Android tablets

Step of the umbrella change `native-surfaces`, phase 4 (Android tablets; there is no Wear OS app, umbrella design D8). It brings the native set that phases 2 and 3 built for phones (the frame, Today, the lists and quick add) to windows of 600 dp and wider, as a sidebar beside the list and, from 900 dp, the task beside both. Read the umbrella's design for views (D2), intents (D3), encrypted accounts (D6) and the promotion rule (D7), `native-lists-android` for the list surface this change reuses, and `tablet-shells` for the window and pointer behaviour it builds on.

## Why

With Native screens on, the frame steps aside at 600 dp (`NavStack.framed`): a tablet, an open foldable or a phone in a wide split window shows the web app as if the setting were off. So the people with the most screen get none of the native feel, and an open foldable changes feel when it is unfolded. The web app's own tablet layout (`tablet-layouts`) already says what each width shows: from 600 dp the task as an overlay over the list, from 768 px the sidebar, from 900 px the list and the task side by side. This change draws that layout natively, with the surfaces the phone already has.

## What Changes

- **The tablet frame.** From 600 dp of window width, with Native screens on, the frame draws a native sidebar in place of the tab bar and the drawer, and the native list beside it. From 900 dp it adds a detail pane that hosts the web task page beside the list. Below 600 dp nothing changes.
- **A `sidebar` view.** The web app gives the sidebar as a view: the destinations in the person's order with their counts, the favourites, the projects with their folders and colours, the labels and the filters, built from the sidebar's own model (`useSidebarGroups`, `useSidebarCounts`). Tapping an entry navigates as the web sidebar does. Editing the sidebar (new project, rename, reorder) happens on the web pages its menu opens: All projects, All labels and Settings.
- **List and detail.** From 900 dp, opening a task from a native list shows the task page in the detail pane, keeps the list and its scroll where they are, and marks the open row. Below 900 dp the task opens over the list as on a phone, with the sidebar still beside it.
- **Hardware keyboard.** Key presses the native surfaces don't use go to the web app, so the shortcut registry works as in the browser. Up and down arrows move through a native list's rows, Enter opens the row, and Space completes it.
- **Resize and fold.** Crossing 600 or 900 dp (rotation, fold, split screen, a freeform window) keeps the route, the open task and the list's scroll, building on `tablet-shells`' `resizeableActivity`.
- **Quick add** opens the native sheet as a centred dialog on a tablet, not a bottom sheet.

Not **BREAKING**. No op field, no server change and no new environment variable. With Native screens off, or against a web app without the `sidebar` view, a tablet shows the web app as today.

## Out of scope

- iPad (`native-tablet-ios`, phase 5).
- A native task page (`native-task-page`, phase 7, only by the promotion rule): the detail pane hosts the web task page.
- Dragging a task onto a sidebar project, or reordering the sidebar natively: both stay in the web sidebar's dialogs.
- Native lists beyond the phone's native set: a board, the calendar and other layouts stay web, in the list's place beside the sidebar.
- Multiple windows of the app at once, and Wear OS.

ROADMAP.md: "Native surfaces", phase 4.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: the native frame, lists and quick add on Android tablets and wide windows.
- `native-shells`: the `sidebar` view, and the task route shown in a detail pane.

## Impact

- New: `web/src/app/surfaces/sidebarView.ts`, `useSidebarView.ts`, `SidebarViewHost.tsx`; `mobile/android/app/src/main/java/app/opentodo/surfaces/sidebar/`, `frame/TabletFrame.kt`.
- Changed: the contract (`sidebar` view and `ShellSidebar*` types, `frame` gains `sidebar`, `navigate` gains `replace`), `NavStack.framed` (the width rule), `Frame` (one frame chooses the phone or tablet layout), `ListScreen` (keyboard focus and the selected row), the quick-add host (dialog on tablets), `docs/android-app.md`.
- Size: the provider is in the lazy channel chunk, so the web first load is unchanged. Android: about 0.1 MB.
