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

`views/today.ts` calls the same selectors the phone Today calls (the closed-list Today query, `rowModel.tsx`'s details, the tiles' counts and the groups' order), and maps the result to the contract's `ListView`: `{ header: { title, subtitle, menu: MenuItem[] }, tiles: Tile[], sections: Section[], cards: Card[], empty?: Empty, locked: boolean }`. A `Section` has `{ id, title, count, action?, rows: RowView[], collapsed?, reorderable }`. A `RowView` has `{ id, title, detail, tone, priority, state, badges[], actions[], a11y }`. Each `actions` entry is one of the contract's intents with its prepared arguments (for example `reschedule` with the group's choices). The surface never builds an intent's arguments itself.

`ListView`, `Section`, `RowView`, `Tile`, `Card` and `MenuItem` are generic: Inbox, Upcoming and projects reuse them in `native-lists-android`.

### D2. Intents call the phone's own actions

`intents/tasks.ts` maps each intent to the function the phone row or menu calls (`completeTask`, `rescheduleTasks`, `setPriority`, `moveToProject`, `deleteTasks`, `reorderWithin`). It gets the undo entry and toast message from the same code, so the native toast says exactly what the web toast says. A repeating task's completion moves it to its next occurrence, as on the web. `reorder` is offered only on sections the phone lets the person reorder.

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

### D6. Start, readiness and optimistic state

- The last `today` view is stored on stop and on every 10th push (cheap JSON), in the app's private storage, following the widget publication's rules: no titles while locked, deleted on lock, sign-out and server change. On a cold start it is drawn at once, dimmed by nothing (it is the real last state), and replaced by the first live version.
- Optimistic overlay: a map of `rowId → expected effect` applied over the latest view. An entry is removed when a view confirms it (the row is gone or changed as expected), or after 10 seconds while the engine is ready, which restores the row and shows the answer's message (umbrella D3).
- Before `ready`, intents queue in memory in order. When the queue is not empty at `ready`, they are sent before the first subscribe.

### D7. Performance

- View budget: 8 ms for 200 rows on the 10,000-task account, in `vitest.perf.config.ts`. Recorded in `docs/performance.md`.
- Surface budget: no frame over 16 ms in a Macrobenchmark fling of 200 rows on the CI emulator. The first row from the snapshot within 400 ms of the launcher tap on the slowest of the owner's phones.
- If the web app's `painted`, measured in `native-chrome-android`, is over 1.5 s, this change adds the engine's headless entry: the web view loads the app without rendering the hosted page until one is shown, so `ready` comes sooner.

## Data model, size and budget

- Data model: none. No op field. The stored view is device storage under the widget rules.
- Web first load: unchanged (providers and handlers are lazy).
- Android: about 0.15 MB.
- Interface budget: Today keeps the phone's chrome (the header plus the tiles row, so 2 rows above the first group), at most 7 properties per row (the row view has at most title, detail, priority and three badges), the frame's 4 tab destinations, and one vertical scroll region.

## Risks / Trade-offs

- [The view and the web Today diverge in a corner case] → Both are fed by the same selectors. A vitest compares the `today` view with the web Today's rendered rows for the seeded day used by `closedListToday.test.tsx`.
- [A hosted date sheet over a native list feels like a seam] → The frame presents it as a sheet with the native scrim and drag. `native-quick-add` replaces it with a native date picker.
- [Large Todays (hundreds of overdue tasks)] → The view pages Earlier by 200 rows, with a "Show all" row opening the next page.

## Migration Plan

Behind Native screens. The Today route is native when the setting is on and the shell lists `surface:today`. Otherwise it is hosted. Rollback: drop `surface:today` from the capabilities.
