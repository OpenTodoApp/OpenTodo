# Proposal

## Why

The reminder panel offers "at due time" and the chip for a zero-minute reminder already reads "at due time" in every supported quick add language. For example, `Call mom today at 19:00 remind me at due time` leaves the words in the title. The workaround is typing the time twice, e.g. `remind me at 19:00` for a task due at 19:00 which sets a reminder at 19:00. The main issue is that the phrase (i.e. `at due time`) isn't recognized.

## What Changes

- **A due-time phrase is added to the reminder grammar.** After a reminder word the body can now be the due-time phrase of the active language. There is one phrase for each supported language such as `remind me at due time` and `erinnere mich zur fälligkeit`. English and Turkish are verified by a speaker while the rest aren't.
- **It stores as offset 0, not a fixed time.** `Call mom today at 19:00 remind me at due time` gets a reminder at 19:00 that follows the task when it moves. A date-only due counts as 09:00, like every other offset.
- **Without a due date it waits.** The reminder is created with no time set. The chip reads `at due time · needs a due date` and it goes live once the task gets a due date. Same behavior as `remind me 30 min before` on an undated task.
- **The reminder word is still required.** `Call mom at 19:00 at due time` keeps the words in the title the same way `remind me` alone does.
- **Both ports, one grammar.** The Go port reads the same phrases through the shared vocabulary file, so the parse route, `ot add --natural` and `ot add --remind "at due time"` behave like the web app, and the shared vectors keep the two parsers identical. The `--remind` help and its usage error name the phrase.

Not **BREAKING**: no op field changes, no route, no new environment variable.

## Out of scope

- Editing an existing reminder from the line (as today).
- A due-time phrase without a reminder word.
- New chip wording: offset 0 already renders as "at due time" and "needs a due date" already exists, both translated.
- Any change to how reminders are stored, synced or delivered; the reminder op is untouched.

## Roadmap

No ROADMAP.md item covers this and the change is too small for a row. The issue is #2533.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `natural-language-capture`:
  - MODIFIED "Reminder phrases": the body after a reminder word may also be a due-time phrase, which becomes a relative reminder with offset 0.
- `cli-client`:
  - MODIFIED "Add and edit tasks": `--remind` accepts the due-time phrase, with a scenario for it.
  - MODIFIED "Natural-language line in `ot add`": a scenario for a line carrying the phrase.

## Impact

- **Parser:** one new branch in `parseReminderAt` on each side (`web/src/lib/nlp/reminders.ts`, `internal/quickadd/reminders.go`) and one new vocabulary list, `dueTimeWords`, in `web/src/lib/nlp/vocab/types.ts` and all nine languages, exported to `internal/quickadd/vocab.json` by `npm run nlp:vocab`.
- **Chips, creation, delivery:** nothing. `describeOffset(0)` renders "at due time", `ParseChips` appends "needs a due date" when the line has no due, `planReminders` stores `kind: "relative"` with `offset_minutes: 0`. All existing behavior.
- **CLI:** the `--remind` help and the usage error gain the phrase; `go test ./internal/cli -update` rewrites `testdata/schema.golden.json`.
- **Docs:** one sentence and one table row in `docs/quick-add.md`, then `make docs`.
- **Size:** a few phrases in the existing vocabulary. No dependency, no data model change, no measurable bundle movement.
