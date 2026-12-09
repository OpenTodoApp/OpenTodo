## 1. The web side

- [x] 1.1 Contract:
  - `ShellListView.primary` and `mark`;
  - `ShellRowView.fold`;
  - `ShellListSection.add`;
  - `ShellTaskIntent.layout`;
  - `ShellQuickAddLine.section`;
  - `ShellQuickAddSpan.color`;
  - `ShellQuickAddPreview.placeholders`.

  Generated TypeScript, Kotlin and Swift; fixtures updated. Verified by `make bridge-contract` and the fixture tests.
- [x] 1.2 The `list` view: Process (D1), row folds and `fold-row` over one fold store (D2), the project's mark and line (D3), sections' add (D4), Display options and layouts in the menu (D5). Verified by `surfaces/listView.test.tsx` and `ShellChannelHost.test.tsx`.
- [x] 1.3 The `quick-add` view and intent: span colours and placeholders (D7), a line's section (D4). Verified by `surfaces/quickAdd.test.tsx`.
- [x] 1.4 Budgets: the list and quick-add perf tests stay within their budgets. Verified by `vitest.perf.config.ts`.

## 2. Android

- [x] 2.1 The list screen: the header's primary button, the dot, row chevrons, sections' "+" opening the native sheet with the section. Verified by `ListModelTest`, `FrameTest` and `ListUiTest`.
- [x] 2.2 The tab bar's one size (D6). Verified by a `TabBar` UI test at 200% font.
- [x] 2.3 The quick-add sheet: tint per colour, dashed Project and Label chips, one state write per answer and split scopes (D7, D8). Verified by `QuickAddSurfaceTest` and `QuickAddUiTest`.
- [x] 2.4 Shots in light and dark at 1x and 2x font: the Inbox with Process, a project with its dot, line, folds and "+", and the sheet with colours and placeholders. Verified by the CI gallery.

## 3. Measure and check

- [x] 3.1 Device check rows in `mobile/AUDIT.md`:
  - each item of the proposal on the OnePlus 6;
  - frames per keystroke in the sheet (`gfxinfo`).

  Verified by each row's result. The round's fixes: a subscription the shell sends again starts over in the web channel (`shellChannel.test.ts`); the launch's picture cannot outlive a page on another screen (`FrameTest`); the sheet shows with the keyboard.
- [x] 3.2 `docs/android-app.md` and changelog fragment `changelog.d/Changed/native-lists-polish.md`. Verified by `make docs-check`.
- [x] 3.3 `npm test`, `npm run build`, `make android`, `make openspec-validate`, `make repo-check` and `make check` pass. Verified by their exit codes.
