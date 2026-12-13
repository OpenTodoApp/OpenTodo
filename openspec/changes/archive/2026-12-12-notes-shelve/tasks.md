# Tasks

## 1. The field

- [x] 1.1 `note.shelved_at` (`kNullableNumber`, default null) in `internal/sync/ops.go` `Schema`; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`; verify with `go test ./internal/sync/...`.

## 2. Web

- [x] 2.1 `Note.shelved_at`, `NoteEntry.shelved`; the `shelved` token in `lib/noteQuery.ts` with a unit test.
- [x] 2.2 The shelf rule (D2) on the Notes page, the Stream, the Graph and the sidebar; "Shelved" on rows and the open note.
- [x] 2.3 `shelveNotes` in `lib/noteBulk.ts`; Shelve / Unshelve in the note menu, the bulk Actions and on `e` (`notes.shelve`); strings in every locale. Verified by a happy-dom test.

## 3. Docs and checks

- [x] 3.1 The notes help, changelog fragment, ROADMAP row; `make docs`, `make check`, shots and the ui-reviewer.
