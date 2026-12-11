# Design: native-lists-android

## Context

- The phone lists are specified by `phone-ui` ("Upcoming's week", "The look of the phone lists", "A quieter Today and Upcoming on a phone", "Labels and Show on rows on phone rows"), the list specs (`reusable-lists`, `task-list-presentation`, `list-display-options`) and `app-shell` rows. They are drawn by `web/src/phone/screens/PhoneList.tsx` over `useListScreen` and `useListModel`, the same model as the desktop lists, with the phone row of `rowModel.tsx`.
- `native-today-android` built the pattern: `todayView.ts` maps the phone Today to `ShellListView`, `tasks.ts` answers the `task` intent through the web row's own functions, and the Android `TodaySurface` and `TodayScreen` draw it inside the frame, start from a kept view and keep an optimistic overlay. `ShellListView`, its sections, rows, cards and menu were made generic for this change (its design D1).
- The frame (`native-chrome-android`) owns the tab bar, the stack and the pictures; it shows the native Today over the page while the page is on Today at depth 0.

## Goals / Non-Goals

**Goals:** Inbox, Upcoming, a project's list and a label's list native on Android, equal in content to the phone lists; one view, one surface and one screen for every list, Today included, so the next list costs a mapping and not a screen; a fling of 200 rows with no frame over 16 ms.

**Non-Goals:** selection and bulk actions, dragging across groups, lists in other layouts, the lists the promotion rule does not name yet, iOS, tablets.

## Decisions

### D1. One `list` view, keyed by the route

The contract gains the view `list`, whose subscribe carries `ShellListRef { route }`: the list's route path as the page gives it in `navigated` (`/`, `/upcoming`, `/project/<id>`, `/label/<id>`). Its data is the `ShellListView` Today already uses. The `today` view stays, so Today and its kept view are unchanged; a later change can fold it into `list`.

The channel's view providers receive the subscribe's arguments (they took none so far). The channel host keeps one feed per route, mounts one `ListViewHost` per route while it has subscribers (in the channel's lazy chunk, as `TodayViewHost`), and unmounts it when the last one leaves.

`listView.ts` maps what `PhoneList` draws to the view with Today's helpers, moved to `listParts.ts` so both use them: `rowView` (the phone row's facts, its tones and its project's colour), `rowActions`, `sectionOf` and `words`. `useListView(route)` gathers the inputs from `useListScreen`'s model: the groups, the title, the meta line, the display options and the list's parts. A route that the native list does not draw (D5) gets the title alone and `native: false`, so a stale subscription never shows a wrong list.

### D2. What each list adds

- **Inbox**: its groups (`useListModel`'s, the Inbox sections included), the routines slot (`RoutinesInboxSlot`) as a `routines` card when it shows something, and the empty state's words.
- **Upcoming**: `strip`, the week of day pills of "Upcoming's week": seven days from tomorrow, each `{ id, label, day, count, a11y }`, where `id` is the day's section id, so a tap scrolls there and a day without tasks is drawn but not offered. Each day section carries the day's calendar events, while shown, as `events: [{ title, when }]` (at most six), drawn as compact lines above the day's rows; the note on the events' freshness is a card at the end.
- **A project**: `hue`, the project's colour for the header's light (the phone's `phone-glow` hue); the project's sections, each with its `fold` (D3); the completed tasks as a section `completed` with its count, folded, whose tap opens the web list with Completed shown; the project note as a `note` card that opens the note; Add section as an item of the menu that opens the web list's Add section. Read-only projects carry rows without actions other than open.
- **A label**: `hue` from the label's colour; its rows, grouped as the phone groups them.

The menu of every list carries Select, which opens the web list in selection mode (Today's D5); the display options and reordering stay in the web list in this change (the `reorder` intent moves Today's day order only), so a section's rows are not reorderable in the view. A card or a section whose route is the list's own (the note, the completed tasks in full) shows the web page over the native list until the route changes.

### D3. Folding is an intent

Today's folds are device state (`useCollapsedGroups`), and the native Today kept them locally. The other lists fold in more than one store: Upcoming's days in the device's group store, a project's sections in the device's section store (`setSectionCollapsed`, kept per device like the web list's), its completed tasks in another key. So every fold now goes through the new `fold` action of the `task` intent: `{ action: "fold", ids: [], section, open, route }`. The web app applies it to whatever store the list folds in, so the native list never decides where a fold lives, and a fold made natively is the web list's fold on that phone. (The device check found that the first draft of this design called the section fold synced: it is not, on the web either.) The surface shows the fold at once (the optimistic overlay holds it) and the next view confirms it.

### D4. Moving a task to a project

The hold menu gains Move to project, `sheet: "move"`: the web app opens the project picker the list's row menu uses (`RowPickerDialogs`), for that task, over the native list as the date sheet is. The move happens there, with its Undo, and the next view drops or keeps the row.

### D5. Which routes are native

The web app knows a list's layout and kind; the shell does not. `navigated` gains `list: boolean`, true when the page is a list the `list` view draws: Inbox, Upcoming, a project in its List layout, a label. The frame shows the native list for a route at depth 0 with `list: true` and the native Today for Today, as before, and the web page otherwise. Switching the layout of a project to Board sends a new `navigated` with `list: false`, and the page shows.

### D6. One surface and one screen for every list

On Android, `TodaySurface` becomes `ListSurface(name, route)` and `TodayScreen` becomes `ListScreen`: the header with the light (tinted by `hue`), the drawer and menu buttons, the tiles (Today), the strip (Upcoming), the cards, the sections with their headings, folds, events and rows, the empty state and the toast. The rows, swipes, hold, drag, Undo and pull to sync are Today's, unchanged. `Frame` keeps a small cache of surfaces by route (the current one and the last four), so a list the person comes back to draws its last view at once and then the live one. The cold start keeps the view of the list left (today's `frame-today.json` becomes `frame-list.json` with its route), under the same rules: same server, build, day for Today, no encrypted account.

### D7. Performance

The budgets of `native-today-android` D7 hold for every list: first row from a kept view within 400 ms of the launcher tap, and a fling of 200 rows with no frame over 16 ms on the OnePlus 6. Its fling had about 3 % of frames between 16 and 21 ms. Candidates, to be measured one by one with `dumpsys gfxinfo` and a Compose composition trace before the fix is chosen: rows recomposed by an unstable parameter (lambdas made per item, `RowFact` lists rebuilt per view), the row's `Modifier.semantics` and custom actions built on every composition, and the per-row `animateItem()`. The view budget (8 ms for 200 rows) applies to `listView` too and is recorded in `docs/performance.md`.

**Measured cause and fix (2.5).** The shared row (`TaskRow`) asked for its intrinsic height (`height(IntrinsicSize.Min)`) so the check's target could fill a two-line row: Compose then measures every row twice, the text included, on each new row a fling brings in. The row now keeps its minimum height on the check and the text instead, and the list remembers each row's model by its row, so a view that leaves a row unchanged does not rebuild it. The before and after numbers on the OnePlus 6 follow.

**Measured (3.1).** OnePlus 6, release APKs (main at `b458736` before, this change at `f56fc13` after), the same server and account; `gfxinfo` reset, five flings down and five up, three runs each. Each set has one heavy run, so the medians are compared.

| Screen | Frames | Janky % (median) | p90 | p99 | Frames > 16 ms (median) |
| --- | --- | --- | --- | --- | --- |
| Today, 203 rows, before | 745–755 | 11.7 | 16–17 ms | 20–23 ms | 79 |
| Today, 203 rows, after | 746–752 | 8.6 | 15–22 ms | 19–26 ms | 54 |
| Inbox, 203 rows | 706–714 | 5.1 | 15–20 ms | 18–25 ms | 29 |
| A project, 200 rows in two sections | 729–735 | 6.7 | 15 ms | 19–20 ms | 41 |

The rows here carry a project and a label, so Today's "before" is heavier than the 3 % of `native-today-android`'s plain rows. The row change cuts the frames over 16 ms on Today by about a third; the lists stay at p90 15 ms in their median runs. A fling with no frame over 16 ms is not reached yet: the next candidates are the per-row `animateItem()` and the semantics built on each composition, for a later change.

**Switching (3.1).** By tab, Inbox → Today → Inbox has its rows in the first frame each way. By the drawer, the page's own project showed for a moment before the native one, while its first view came: a list that waits for its first view now draws its canvas for up to 400 ms instead (`ListSurface.waiting`). While the drawer is open, the list behind its scrim is the web list: the drawer is the page's, and the native list steps aside for it as for a sheet.

**Cold start under Last used (3.2).** At the root, the web app shows the Inbox while it reads the start view, then opens the last list. Its `navigated` for the root reached the frame first, which then forgot the kept list as "another screen than the one pictured". The root's `navigated` now waits for the launch's start view (`launchPending`), so the frame hears only of the screen the launch ends on.

## Open questions

Found by the device check and left for a follow-up change (`native-lists-polish`), each still in reach through the web list (switch off) or the project's page: the Inbox's Process button, a parent row's fold chevron for its subtasks, a project's colour dot and "% done" in the header, a section's "+", the display options and the layout switch in the native menu, and the tab bar's label at 200%.

## Data model, size and budget

- Data model: none. No op field; the fold uses the existing section fold.
- Web first load: unchanged (providers and handlers are lazy).
- Android: about 0.1 MB, mostly the strip and the generalized screen.
- Interface budget: each list keeps the phone's chrome (the header, plus the strip on Upcoming), at most 7 properties per row, the frame's 4 tab destinations and one vertical scroll region.

## Risks / Trade-offs

- [A list's part has no native drawing yet] → The view leaves the part out only when the phone leaves it out; otherwise it is a card that opens the web page (umbrella D7, parity), so nothing is out of reach.
- [Several lists subscribed at once cost the web app work] → Only the shown list and Today are subscribed; the cache keeps views, not subscriptions.
- [A project's layout changes while its native list shows] → `navigated` with `list: false` hands the route back to the page (D5).

## Migration Plan

Behind Native screens. A route is native when the setting is on and the page says `list: true` (a web app without the `list` view never says it); otherwise it is hosted. Rollback: an app release whose frame no longer shows native lists; the web app's view stays unused.
