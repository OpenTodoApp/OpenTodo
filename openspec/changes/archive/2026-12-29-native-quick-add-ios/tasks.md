## 1. The native sheet (iPhone)

- [x] 1.1 `QuickAddSurface` (D1). Verified by `QuickAddSurfaceTests`: queries no more often than every 30 ms and a stale answer dropped; a tool inserts its token in its range; a dismiss adds the spans; send sends the intent and empties the field, a failed send gives the line back; a locked answer gives way to the web sheet; the remap of spans with an edit.
- [x] 1.2 `QuickAddSheet` with the tinted field, the chips, the misses, the dashed dates and placeholders, the tool row and the tools' sheets (D2, D3). Verified by shots in light and dark at the default and the largest accessibility text size, with a line that has chips (`QuickAddSheetTests`).
- [x] 1.3 The frame opens the sheet from the add button where `addTask` is true, from the Inbox hold and from a section's "+", and falls back to the web sheet (D4). Verified by `FrameControllerTests`.

## 2. Check and ship

- [ ] 2.1 Device check rows in `mobile/AUDIT.md`, on the owner's iPhone through TestFlight: the same lines in the native and web sheets, offline add, Undo, each tool, a dismissed chip, three pasted lines, More options, Notes' add button, VoiceOver, the largest text size. Needs `ios-distribution` 4.7. Verified by each row's result. Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
- [x] 2.2 `docs/ios-app.md`, `mobile/README.md`, `mobile/contract/parity.json` (the iOS quick add's entry), changelog fragment `changelog.d/Added/native-quick-add-ios.md`. Verified by `make docs-check` and `make repo-check`.
- [x] 2.3 `make openspec-validate`, `make repo-check` and `make check` pass, with the full CI run including iOS. Verified by their exit codes.
