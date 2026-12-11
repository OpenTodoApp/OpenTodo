## 1. The `sidebar` view and the detail pane (web)

- [ ] 1.1 Contract: the `sidebar` view, `ShellSidebarView` (`destinations`, `groups`, `selected`, `menu`), `ShellSidebarEntry` and `ShellSidebarGroup`; `navigated` gains `pane: "detail" | null`; the list row view gains `selected`. Generated TypeScript, Kotlin and Swift, fixtures regenerated. Verified by `make bridge-contract` and the fixture tests.
- [ ] 1.2 `sidebarView.ts`, `useSidebarView.ts` and `SidebarViewHost.tsx` in the lazy channel chunk, built on `sidebarDestinations`, `useSidebarGroups` and `useSidebarCounts` (design D2). Verified by `sidebarView.test.tsx`: for the seeded account the view lists the web sidebar's entries, order, counts, colours and folds; a locked encrypted account gives destinations and counts only.
- [ ] 1.3 Sidebar folds through the `fold` action, and the menu entries open the web sidebar's dialogs. Verified by intent tests: a folder's fold lands in the web sidebar's store; New project opens the web dialog.
- [ ] 1.4 The detail pane (design D3): with `pane: "detail"` the task route draws the task page only, closing reports an empty pane, a second task replaces the first without a history entry. Verified by a channel host test and `npm test`.
- [ ] 1.5 View budget: `sidebarView` under 4 ms on the 10,000-task account with 200 projects (`vitest.perf.config.ts`), recorded in `docs/performance.md`. Verified by the perf test.
- [ ] 1.6 `npm test` and `npm run build` in `web/`. Verified by their exit codes.

## 2. The tablet frame (Android)

- [ ] 2.1 `NavStack.layout(setting, widthDp, onServerPage)` returning `None`, `Phone` or `Tablet(detail)`, with the widths of design D1. Verified by a JVM test at 412, 599, 600, 673, 899, 900 and 1280 dp.
- [ ] 2.2 `TabletFrame`: the sidebar surface (`surfaces/sidebar/`), the content area and the detail pane hosting the web view; the rail when the list would keep less than 400 dp. Verified by Compose tests on the seeded fixtures and `TabletShots` (Pixel Tablet 1280 dp landscape and 800 dp portrait, Pixel Fold 673 dp; light and dark) in the CI gallery, compared with the web's shots at the same widths.
- [ ] 2.3 Opening a task from a native list at ≥ 900 dp shows it in the pane and marks the row; closing empties the pane; Back closes before leaving the list. Verified by `FrameTest`.
- [ ] 2.4 Resize and fold (design D5): crossing 600 and 900 dp keeps the route, the open task, the list's scroll and the web page's state. Verified by an instrumented test that resizes the activity across both widths, and by the emulator check (3.1).
- [ ] 2.5 Keyboard (design D4): Up, Down, Enter, Space and Delete in a native list; every other key, and every key with a modifier, dispatched to the web view. Verified by `ListsUiTest` key tests and an instrumented test that `q` opens quick add from a focused native list.
- [ ] 2.6 Quick add as a centred dialog from 600 dp (design D6). Verified by a Compose test and a shot in `TabletShots`.

## 3. Check and document

- [ ] 3.1 Device check rows in `mobile/AUDIT.md`, on the Pixel Tablet and Pixel Fold emulators, recorded as emulators: each native list beside the sidebar, the sidebar against the web sidebar (switch off and on), a task in the pane and a second one, Back, rotate, fold and unfold with a task open, split screen at half width, a freeform window resized across 900 dp, the keyboard rows of the "The keyboard" scenario, quick add, a locked encrypted account, TalkBack on the sidebar, 200% font. Verified by each row's result and hardware recorded.
- [ ] 3.2 Decide the open question on the rail between 600 and 768 dp from the 673 dp row, and record it in design D1. Verified by the design.
- [ ] 3.3 `docs/android-app.md` (Native screens on tablets) and changelog fragment `changelog.d/Added/native-tablet-android.md`. Verified by `make docs-check`.
- [ ] 3.4 `npm test`, `npm run build`, `make android`, `make openspec-validate`, `make repo-check` and `make check` pass. Verified by their exit codes.
