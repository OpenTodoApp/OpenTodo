# Tasks

## 1. Build

- [x] 1.1 Declare `habit_ask_note` in `internal/sync/ops.go`, regenerate the op schema, the v1 surface and the OpenAPI description; verify with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, `go test ./internal/sync ./internal/httpapi`
- [x] 1.2 The habit form's **Ask how it went after each check-in**, off by default; verify with `src/app/habits/habitTargets.test.tsx` (the form saves it)
- [x] 1.3 A check-in (and Slipped) opens the line only on a habit that asks; the line and **Add a note** carry **×** Not now; verify with `src/app/habits/habitNotes.test.tsx`
- [x] 1.4 Text in every shipped language, docs/habits.md, changelog fragment; verify with `make i18n-check` and `make docs-check`
- [x] 1.5 Shots at 1280 and 390 px, light and dark, in the pull request; `make check` green in CI

## 2. Try

- [ ] 2.1 @person Try it on your phone.
  - Check in a habit from Today without changing anything.
  - Open the habit, tick "Ask how it went after each check-in" and save.
  - Check it in again tomorrow, then tap the × beside "Add a note".
  - Expect: the first check-in asks nothing; after ticking the option the note line shows, and the × puts it away with the check-in kept.
