# Design: native-today-android

## Context

- The phone Today is specified by `phone-ui` ("Today at a glance", "A calm Today on a phone", "A quieter Today and Upcoming on a phone", "Phone details that say a thing once", "The look of the phone lists"), `app-shell` rows and the list parts listed in `phone-lists` task 4.1 (briefing, events and their toggle, habits strip, away notice, Earlier actions, Done today, Log a win, Close the day, time totals).
- Its rendering lives in `web/src/phone/screens/PhoneList.tsx`, `PhoneTaskRow.tsx` and `rowModel.tsx`, the row model shared with the widgets' details.
- `bridge-contract` gives views and intents. `native-kit` gives the components. `native-chrome-android` gives the frame, hosted pages and snapshots.

## Goals / Non-Goals

**Goals:** a Today that feels native in every touch, equal in content to the phone Today, with the row model reused from the web, and a pattern (`view` + `intents` + `surface`) the following lists copy.

**Non-Goals:** native versions of the cards' full content, selection mode and tablets.

## Decisions

### D1. The `today` view reuses the phone's row model

`web/src/app/surfaces/todayView.ts` maps what the phone Today draws to the contract's `ShellListView`: the groups of the phone's own list model (`useListModel`), the row facts of `rowModel.tsx` (`factsOf`, `shownTitle`), the glance's tiles (`glanceOf`) and the briefing. `useTodayView.ts` gathers those inputs; `TodayViewHost.tsx` is mounted by the channel host only while a surface subscribes, in its own chunk. The view is `{ view, title, subtitle?, menu, tiles, cards, sections, empty?, locked }`. A section is `{ id, title?, count?, rows, more?, folded?, reorderable, actions?, tone?, hint? }`, with at most 200 rows and the rest counted in `more`. A row is `{ id, title, done, priority, depth?, contextual?, facts, actions, route, a11y }`; a fact is `{ kind, text, tone?, color? }` (the time, the date, the deadline, the project with its colour, the labels, the subtasks), so the native row draws the same details in the same order as the phone row. Each action carries the `task` intent it sends, with its arguments ready (Earlier's Reschedule carries the dates of Today, Tomorrow and Next week). The surface never builds an intent's arguments itself. The subtitle is the phone's lead line (`useTodayLead`: the day, Away until, the closed list's fill and the planned and tracked totals). Today's calendar events, while shown, are cards after the briefing, at most six. Kinds (`kind` of a fact, a tile or a card) are plain strings, so a later kind is drawn plainly or skipped rather than refusing the view.

`ListView`, `Section`, `RowView`, `Tile`, `Card` and `MenuItem` are generic: Inbox, Upcoming and projects reuse them in `native-lists-android`.

### D2. Intents call the phone's own actions

`web/src/lib/intents/tasks.ts` answers one `task` intent, `{ action, ids, date?, priority?, before?, after?, sheet?, view? }`, through the functions the web row and the bulk bar call (`completeUndoable`, `trashUndoable`, `applyBulk`, `moveInViewOrder`), and the `undo` intent through `undoBatch`. The answer carries the Undo token and the toast's words from that same code, so the native toast says exactly what the web toast says. A repeating task's completion moves it to its next occurrence, as on the web. `reorder` is offered only on sections the phone lets the person reorder. `sheet` opens a web sheet over the native screen: the date sheet of the row's left swipe, quick add with Log as done on (Done today's Log a win), or the web Today in selection mode (Select in the menu), where moving to a project, labels and every bulk action stay. A one-task move to a project is not offered in the hold menu yet: there is no one-task project sheet on the phone to reuse; `native-lists-android` adds it.

### D3. The surface: a lazy list with stable ids

`TodayScreen` is a `LazyColumn` keyed by row id, with `animateItem()` for moves, inserts and removals, sticky section headers off (the phone has none), and `PageHeader` collapsing on scroll. Diffing is by row id plus a content hash from the view. Only changed rows recompose.

- **Swipe**: right past 64 dp completes (the circle fills, `success` haptic, row leaves). Left past 64 dp offers schedule, which sends `open-sheet { kind: "date", task }` to the web app, and the frame shows the web date sheet over the native screen as a hosted sheet. Thresholds and colours follow the phone's row swipes.
- **Hold**: a native menu of the row's `actions` (Complete, Schedule, Priority, Move, Delete), with the `tick` haptic on lift.
- **Drag**: in a `reorderable` section, after the hold, the row lifts (`row-lift-overscroll`) and reorders. Drop sends `reorder` with the new neighbours.
- **Tap**: the task page, hosted, pushed by the frame.
- **Header menu**: the view's `menu` items. Display options opens the web sheet. Select opens selection in the web Today (D5).

### D4. Cards for parts that stay web

A `Card` is `{ kind, title, summary, tone, open: { route | sheet } }`. Kinds in this change: `briefing`, `habits`, `away`, `close-day`, `totals`, `log-win`. The surface draws a compact card per kind it knows, in the phone's order, and a tap opens its target hosted. An unknown kind is drawn as a generic card with its title and summary. The view leaves out a card exactly when the phone Today leaves it out (for example, the briefing when it has nothing to say), so the rules stay in one place.

### D5. Selection is web

Selection and bulk actions are complex and rarely used on a phone. Choosing Select in the menu replaces the native Today with the hosted web Today in selection mode for that session, and leaving selection returns to the native Today. The parity list records it as `hosted`.

The same holds for every web sheet over Today (the date sheet, quick add, Log a win, the drawer, a dialog): the page sends the `covered` event while its overlay stack is not empty or a list is in selection mode, and the frame shows the web Today under the sheet until `covered` turns false. The native screen keeps its subscription meanwhile, so it comes back current.

### D6. Start, readiness and optimistic state

The list view carries the words the native list draws that no part carries (`words`: Undo, the menus' button, the paged section's line, Syncing), and the pull sends the `sync` intent, answered once the sync ends. The view's last value is kept with the cold start's picture (same server, build and encryption rules, on stop and every tenth view); when the screen left was the native Today, the next launch draws it from that view at once and its intents wait in the channel for the page.

- The last `today` view is stored on stop and on every 10th push (cheap JSON), in the app's private storage, following the widget publication's rules: no titles while locked, deleted on lock, sign-out and server change. On a cold start it is drawn at once, dimmed by nothing (it is the real last state), and replaced by the first live version.
- Optimistic overlay: a map of `rowId → expected effect` applied over the latest view. An entry is removed when a view confirms it (the row is gone or changed as expected), or after 10 seconds while the engine is ready, which restores the row and shows the answer's message (umbrella D3).
- Before `ready`, intents queue in memory in order. When the queue is not empty at `ready`, they are sent before the first subscribe.

### D7. Performance

- View budget: 8 ms for 200 rows on the 10,000-task account, in `vitest.perf.config.ts`. Recorded in `docs/performance.md`.
- Surface budget: no frame over 16 ms in a fling of 200 rows (`dumpsys gfxinfo`) and the first row from the snapshot within 400 ms of the launcher tap (`am start -W`), on the slowest of the owner's phones. The CI emulator (software rendering) records the launch from the picture and from the kept Today in `FrameTimingTest`, bounded at 2 s there; its frame times say little about a phone's, so no fling is gated there.
- A baseline profile ships the app's launch, frame, channel, kit and Today code compiled ahead of time; Compose's libraries bring their own, which profileinstaller installs on an APK from GitHub or F-Droid too.
- If the web app's `painted`, measured in `native-chrome-android`, is over 1.5 s, this change adds the engine's headless entry: the web view loads the app without rendering the hosted page until one is shown, so `ready` comes sooner.
- Measured (3.1, OnePlus 6, release APK with the baseline profile): the launch to Today with its rows from the kept view, `am start -W` median 233 ms, against 401 ms with Native screens off and 1832 ms on the debug APK. Its first frame is the rows. A fling of 200 rows: 3.4–4.1 % janky, p90 14 ms, p99 18–20 ms; the web Today on the same phone 5–37 % janky, p99 23–28 ms. The launch budget is met. The fling budget, no frame over 16 ms, is not: about 40 of 1280 frames pass 16 ms, all under 21 ms, so the native list is steadier than the web one but not perfect. That gap is left to the next native list, `native-lists-android`, which shares the row.
- The kept picture records its route and, for Today, its day: a Today from an earlier day is not drawn, and a launch that opens another screen forgets the picture. The web app sends `navigated` again when the start view's answer comes after the page drew and changes its `launch` word.
- Headless entry, as built (2.7): the cost before anything draws is creating the web view itself (about 1.7 s on a OnePlus 6), not the page. With a cold start from the last list (its picture or the kept view), the activity draws that first frame with no web view in its hierarchy and creates the web view right after it; a link, a notification or a share that arrives meanwhile waits for it. A launch with nothing kept creates the web view at once, as before.

## Data model, size and budget

- Data model: none. No op field. The stored view is device storage under the widget rules.
- Web first load: unchanged (providers and handlers are lazy).
- Android: about 0.15 MB.
- Interface budget: Today keeps the phone's chrome (the header plus the tiles row, so 2 rows above the first group), at most 7 properties per row (the row view has at most title, priority and five facts), the frame's 4 tab destinations, and one vertical scroll region.

## Risks / Trade-offs

- [The view and the web Today diverge in a corner case] → Both are fed by the same selectors. A vitest compares the `today` view with the web Today's rendered rows for the seeded day used by `closedListToday.test.tsx`.
- [A hosted date sheet over a native list feels like a seam] → The frame presents it as a sheet with the native scrim and drag. `native-quick-add` replaces it with a native date picker.
- [Large Todays (hundreds of overdue tasks)] → The view pages Earlier by 200 rows, with a "Show all" row opening the next page.

## Migration Plan

Behind Native screens. The Today route is native when the setting is on and the shell lists `surface:today`. Otherwise it is hosted. Rollback: drop `surface:today` from the capabilities.
