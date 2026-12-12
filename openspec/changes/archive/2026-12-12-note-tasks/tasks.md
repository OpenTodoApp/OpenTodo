# Tasks

## 1. Origin kind `note`

- [x] 1.1 `internal/origin`: `KindNote` in `Kinds`; `Validate` refuses `url` and `provider` on it; `Label()` returns the title, else "Note". Shared vectors gain accepted and refused `note` cases with their labels. Verified by `go test ./internal/origin/... ./internal/ruleval/...`.
- [x] 1.2 Web: `OriginKind` gains `note`; `originLabel` (title, else "Note"), `originIcon` (`notebook-pen`) and the shared vectors test; filter suggestions and rule conversion list the kind. Verified by `web/src/lib/taskOrigin.test.ts`.
- [x] 1.3 `OriginChip`: a `note` origin whose note is on the device and not in the Trash is a button that opens the note; otherwise no link. Verified by a happy-dom test.

## 2. Make task

- [x] 2.1 `lib/noteOps.ts` `planMakeTask` / `makeTaskFromNote` (D3): one batch, one Undo, the note unchanged; `noteActions.makeTask`. Verified by a unit test.
- [x] 2.2 Make task in `NoteMenu` (List, Stream, open note), the Stream's row actions, and `notes.make-task` on `t` for the focused row; none for viewers. Strings in every locale. Verified by `notesStream.test.tsx` and `make i18n-check`.

## 3. Showing the tasks

- [x] 3.1 `NoteTasks` under the open note (D4): open then done, compact rows, nothing when empty. Verified by a happy-dom test.
- [x] 3.2 The open-task count on Stream entries from one map per render. Verified by `notesStream.test.tsx`.

## 4. Docs and checks

- [x] 4.1 `docs/api.md` origin kinds; the notes help page names Make task; changelog fragment; ROADMAP row. `make docs`, then `make check`, shots at 1280 and 390 in light and dark, and the ui-reviewer.
