# Tasks

## 1. Vocabulary

- [x] 1.1 Add `dueTimeWords: string[]` to the `Vocabulary` interface in `web/src/lib/nlp/vocab/types.ts` and one list per bundled language (design D3). Export the list with `npm run nlp:vocab` from `web/` and add `DueTimeWords []string` to the `Vocab` struct in `internal/quickadd/vocab.go`. Verify: `npx vitest run src/lib/nlp/vocab.test.ts` in `web/` and `go build ./...`.

## 2. Parsers

- [x] 2.1 Add the due-time body check to `parseReminderAt` in `web/src/lib/nlp/reminders.ts` (design D2) and five cases to the shared vectors: a timed task, an undated task, a line where the phrase stays literal, a German line and a Russian line, each expecting one `offset` reminder with `minutes: 0` (design D1). Verify: `npx vitest run src/lib/nlp/vectors.test.ts src/lib/nlp/nlp.test.ts` in `web/`.
- [x] 2.2 Mirror the body check in `parseReminderAt` in `internal/quickadd/reminders.go`. Verify: `go test ./internal/quickadd/...` on the shared vectors, including the new lines.

## 3. Creation and chips

- [x] 3.1 Add cases to `web/src/lib/quickAddReminders.test.ts`: `Call mom today at 19:00 remind me at due time` creates one relative reminder with offset 0 firing at `19:00`, and the undated line creates it with no firing time. No production change was expected (`planReminders` and `ParseChips` already handle offset 0). Verify: `npx vitest run src/lib/quickAddReminders.test.ts` in `web/`.

## 4. CLI

- [x] 4.1 Name the phrase in the `--remind` flag help and the usage error in `internal/cli/cmd_tasks.go`, regenerate `internal/cli/testdata/schema.golden.json` with `go test ./internal/cli -update`, and add a `cli_test.go` case for `ot add "Call mom" --due today --time 19:00 --remind "at due time"` and one for `ot add --natural "Call mom today at 19:00 remind me at due time"`. Verify: `go test ./internal/cli/...`.

## 5. Docs, changelog and checks

- [x] 5.1 `docs/quick-add.md`: the reminder sentence in "Repeat and remind" gains the due-time phrase and the example table gains its row. Verify: `make docs && make docs-check`.
- [x] 5.2 One fragment, `changelog.d/Added/quick-add-at-due-time.md`. Verify: `node --test scripts/repo-checks.test.mjs`.
- [x] 5.3 `make check` passes.
- [x] 5.4 Manual smoke on `make dev`: type `Call mom today at 19:00 remind me at 18:00` (chip "1 hour before") and `Call mom today at 19:00 remind me at due time` (chip "at due time"), Backspace dismisses the chip and keeps the words as text, and the task's Reminders list shows "At due time". Record the result in the pull request description.
