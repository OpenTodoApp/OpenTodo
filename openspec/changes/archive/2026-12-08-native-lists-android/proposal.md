# Native lists on Android

Step 5 of the umbrella change `native-surfaces` (phase 3, with `native-quick-add`). It turns the pattern `native-today-android` built for Today (a view the web app computes, intents it applies, a surface that draws) into the lists people open every day. Read the umbrella's design for views (D2), intents (D3), encrypted accounts (D6) and the promotion rule (D7), and `native-today-android`'s design for the Today surface this change generalizes.

## Why

With Native screens on, Today is native but every other list is still the web page inside the frame. Going from Today to Inbox, or from the drawer to a project, the screen changes its feel: the swipes, the hold, the scroll and the start are no longer the native ones. The milestone of phase 3 (M3) is that the lists of daily use are all native, so a tester never meets a web list in the daily path.

## What Changes

- **One `list` view instead of one view per list.** The web app gives any list route (`/`, `/upcoming`, `/project/<id>`, `/label/<id>`) as a `ShellListView`, the same shape Today uses, computed from the phone list's own model (`useListScreen` and `useListModel`) and the phone row's facts. The `today` view stays as it is.
- **What each list adds to Today's parts**:
  - Inbox: its groups, the routines slot as a card, the empty state.
  - Upcoming: the week of day pills under the title (the `strip`), the day groups, each day's calendar events.
  - A project: its colour in the header's light, its sections (folded ones stay folded, the person can fold and unfold), "n completed" as a folded group that opens the web list, the project note as a card.
  - A label: its colour and its rows.
- **Moving a task**: Move to project in the hold menu opens the web project picker for that task, the sheet the list's row menu already uses.
- **The native list on Android**: the screen Today uses, generalized: header, light, menu, groups, rows, swipes, hold, drag, pull to sync, Undo and the empty state, drawn for whichever list route the page is on. A list in a layout other than List (board, timeline, calendar), Anytime, Someday, Assigned to me, Completed and a place stay web.
- **Instant switching**: moving between native lists by tab or drawer draws the new list from its last view at once, then the live one.
- **Smoother scrolling**: the fling over 200 rows measured in `native-today-android` still had about 3 % of frames over 16 ms; this change finds the cause in the shared row and fixes it for every list.

Not **BREAKING**. No op field, no server change and no new environment variable. With Native screens off, every list is the web list.

## Out of scope

- Quick add and a native date picker (`native-quick-add`).
- Selection and bulk actions: Select opens the web list in selection mode, as on Today.
- Dragging a task between sections or between Upcoming's days: the drag reorders within a group; moving goes through the hold menu.
- Lists other than Inbox, Upcoming, a project and a label, and project layouts other than List: they stay web until the promotion rule (umbrella D7) names them.
- iOS (`native-lists-ios`) and tablets (`native-tablet-android`).

ROADMAP.md: "Native surfaces", phase 3.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-surfaces`: native Inbox, Upcoming, project and label lists on Android, and switching between native lists.
- `native-shells`: the `list` view with its route, the `strip`, sections that fold, and the one-task move sheet.

## Impact

- New: `web/src/app/surfaces/listView.ts`, `useListView.ts`, `ListViewHost.tsx`; `mobile/android/app/src/main/java/app/opentodo/surfaces/list/`.
- Changed: the contract (`list` view and its args, `ShellListStrip`, section folding, the `move` sheet), the channel host (views with arguments), the Today surface (its screen becomes the shared list screen), the frame (which routes are native), `docs/android-app.md`, `docs/performance.md`.
- Size: the providers are in the lazy channel chunk, so the web first load is unchanged. Android: about 0.1 MB.
