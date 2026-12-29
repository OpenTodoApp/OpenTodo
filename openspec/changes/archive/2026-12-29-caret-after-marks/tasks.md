# Tasks

## 1. Web app

- [x] 1.1 Marker sides from what typing takes, `stepOutOfMarks` and its keymap, the stored-marks recompute (`web/src/lib/editorMarkers.ts`, `web/src/lib/richtextEditor.ts`). Verify: `npx vitest run src/lib/editorWriting.test.ts`.
- [x] 1.2 `caretAfterMark` from the formatting row (`web/src/app/EditorChrome.tsx`). Verify: `npx vitest run src/app/task-detail/notesFormatting.test.tsx src/lib/editorWriting.test.ts`, `npm test`, `npm run build`.

## 2. Checks

- [ ] 2.1 On an iPhone: type a word at the end of a task's note, double-tap it, tap Bold in the row, type a space and a word: the new word is plain. With a hardware keyboard, put the caret at the end of a bold word and press →: the `**` moves before the caret. Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).

## 3. Docs and release

- [x] 3.1 `docs/note-markdown-source.md`, `docs/formatting-row.md`. Verify: `make docs`, `make docs-check`.
- [x] 3.2 Changelog fragment `changelog.d/Fixed/caret-after-marks.md`.
