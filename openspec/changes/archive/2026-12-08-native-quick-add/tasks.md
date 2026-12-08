## 1. The web side

- [x] 1.1 Contract: the `quick-add` view with `ShellQuickAddLine` args and `ShellQuickAddPreview` data, the `quick-add` intent (`line`, `lines` and `open`), and `ShellChrome.addTask`. Generated TypeScript, Kotlin and Swift; fixtures for an English line, a German line, a line with a dismissed chip, and parsing off. Verified by `make bridge-contract` and the fixture tests.
- [x] 1.2 `quickAddView.ts`: the preview from `parse` and the sheet's chip words, tools and dates (design D1). Verified by `surfaces/quickAdd.test.tsx`: the chips are the parser's, and each tool says what to put where.
- [x] 1.3 The `quick-add` intent through the web sheet's own add path, with list defaults and pasted lines (D2). Verified by `surfaces/quickAdd.test.tsx` over a local database: the list's defaults, a dismissed chip kept as words, pasted lines with one Undo, an empty title refused.
- [x] 1.4 `chrome.addTask`, and the intent's `open` prefilling the web sheet (D3, D4). Verified by `ShellChannelHost.test.tsx` and `surfaces/quickAdd.test.tsx`.
- [x] 1.5 Budget: the preview for a 120-character line under 2 ms (`vitest.perf.config.ts`), recorded in `docs/performance.md`. Verified by the perf test.

## 2. The native sheet (Android)

- [x] 2.1 `QuickAddSheet` and `QuickAddSurface`: the field, the tint, the chips with dismiss, the unmatched tokens, the tool row with the kit's action sheets, send, Undo, the draft (D3). Verified by `QuickAddSurfaceTest` (JVM) and `QuickAddUiTest` over the fixtures: typing sends queries no more often than every 30 ms, and a stale answer is dropped; a tool inserts its token at the caret; a dismiss adds the spans; send sends the intent and empties the field.
- [x] 2.2 The frame opens the sheet from the add button when `addTask` is true and from the Inbox hold, and falls back to the web sheet for a locked account or an older web app (D4, D5). Verified by `FrameTest` (`theAddButtonOpensTheNativeSheetWhereItAddsATask`, `aLockedAccountsAddOpensTheWebSheet`).
- [x] 2.3 Shots in light and dark at 1x and 2x font, with a line that has chips. Verified by the CI gallery.

## 3. Measure and check

- [x] 3.1 On the OnePlus 6, release APK: the sheet and keyboard after the tap, and a keystroke's tint and chips (screen recording and `gfxinfo`). Verified by the numbers recorded in this design.
- [x] 3.2 Device check rows in `mobile/AUDIT.md`:
  - the same ten lines in the native sheet and the web sheet;
  - offline add;
  - Undo;
  - each tool;
  - dismissing a chip;
  - paste of three lines;
  - More options;
  - Notes' add button;
  - TalkBack on the field, chips and tools;
  - 200% font.

  Verified by each row's result and the hardware recorded.
- [x] 3.3 `docs/android-app.md` and changelog fragment `changelog.d/Added/native-quick-add.md`. Verified by `make docs-check`.
- [x] 3.4 `npm test`, `npm run build`, `make android`, `make openspec-validate`, `make repo-check` and `make check` pass. Verified by their exit codes.
