# Tasks

Web tasks run `npm test` and `npm run build` in `web/`. Android tasks run `make android` and are tried on the owner's two Android phones with a debug build. This change needs `native-chrome-android` archived.

## 1. The view and the intents (web)

- [ ] 1.1 Contract: the generic `ListView`, `Section`, `RowView`, `Tile`, `Card`, `MenuItem`, the `today` view and the task intents with their answers. Verified by `make bridge-contract` and fixtures for a seeded day, an empty day, a locked account and a 250-task Earlier (paged).
- [ ] 1.2 `web/src/lib/views/today.ts`: built from the phone Today's selectors and `rowModel.tsx`. Verified by `views/today.test.ts`, which compares the view with the web Today's rows for the seeded day of `closedListToday.test.tsx` (same rows, groups, order and details), checks each card's presence rule against the phone's, and checks that the locked view carries counts only.
- [ ] 1.3 `web/src/lib/intents/tasks.ts`: each intent through the phone's own functions, with undo entries and messages. Verified by vitest with fake-indexeddb: each intent's operations equal the phone action's, a repeating completion moves to the next occurrence, `not-found` and `locked` answers, offline answers `queued` with the operations in the outbox, and a repeated id is applied once.
- [ ] 1.4 Performance: the view for 200 rows on the 10,000-task account in `vitest.perf.config.ts`, at most 8 ms. Verified by `npm run test:perf` (or its equivalent in `web/package.json`) and the row in `docs/performance.md`.

## 2. The native Today (Android)

- [ ] 2.1 `surfaces/today/TodayScreen.kt`: `PageHeader`, tiles, sections, `TaskRow`s keyed by id with item animations, the cards, the empty state and pull to sync. The frame shows it for the Today route when the setting is on. Verified by Compose UI tests over the fixtures (each part present, order kept) and gallery-style screenshots in CI of the seeded day in light and dark at 1.0x and 2.0x.
- [ ] 2.2 Interactions: circle and swipe right to complete, swipe left to schedule (web date sheet as a hosted sheet), hold menu from `actions`, drag to reorder in reorderable sections, tap to open the task, header menu, Select switching to the web Today. Verified by Compose UI tests per interaction against a fake channel, asserting the intent sent and its arguments.
- [ ] 2.3 Optimistic overlay and the 10-second restore, the native `UndoToast`, and the queue before `ready`. Verified by JVM tests of the overlay (confirmed, contradicted, timed out) and the queue (order, once).
- [ ] 2.4 Snapshot of the view under the widget rules (stored on stop and every 10th push, not while locked, deleted on lock, sign-out and server change), drawn on cold start. Verified by JVM tests of the storage rules and an instrumented cold-start test.
- [ ] 2.5 Accessibility: each row's name and custom actions from the view, the tiles and cards as buttons with their summaries, the order of focus, 200% font scale, and reduced motion. Verified by a Compose UI test of the semantics tree and the device check's TalkBack rows.
- [ ] 2.6 `parity.json`: Today's entry with the mirrored requirements and the `hosted` parts (cards, selection, date sheet). Verified by `make repo-check`.
- [ ] 2.7 The headless entry: the first frame (the cold start's picture, then the native Today) drawn before the web view is created, which takes about 1.7 s before anything can draw on a OnePlus 6 (`native-chrome-android` design, measurements). The web view is created after that frame and every path that used it at once (the start, a share, a notification) waits for it. Verified by an instrumented test (the first frame drawn with no web view in the hierarchy, then the page) and `am start -W` on both phones.

## 3. Measure and check

- [ ] 3.1 Macrobenchmark module (test-only) and a baseline profile generated in CI for Today and the kit (moved from `native-kit` 2.3; the profile file in the APK, the reproducible build still holding, and the first composition of Today under 120 ms on the CI emulator). Macrobenchmark fling of 200 rows (no frame over 16 ms) and cold start to the first row from the snapshot (at most 400 ms on the slowest phone), on the CI emulator and by hand on both phones. If the web app's `painted` from `native-chrome-android` exceeded 1.5 s, add the headless entry first and measure again. Verified by the numbers recorded in this design.
- [ ] 3.2 Device check rows in `mobile/AUDIT.md`: the seeded day compared with the web Today side by side (switch off and on), complete by tap and swipe, schedule by swipe, hold menu, reorder, Reschedule on Earlier, Undo, a repeating task, each card's tap, Select, offline completion then sync, a change made on the laptop arriving live, cold start, locked account, TalkBack, 200% font scale, reduced motion. Run on both Android phones. Verified by each row's result and hardware recorded.
- [ ] 3.3 First impressions: the owner and at least two testers use the native Today for three days, and their notes go into `mobile/AUDIT.md`. Verified by the recorded notes.
- [ ] 3.4 `docs/android-app.md` (what is native in Today) and changelog fragment `changelog.d/Added/native-today-android.md`. Verified by `make docs-check`.
- [ ] 3.5 `npm test`, `npm run build`, `make android`, `make openspec-validate`, `make repo-check` and `make check` pass. Verified by their exit codes.
