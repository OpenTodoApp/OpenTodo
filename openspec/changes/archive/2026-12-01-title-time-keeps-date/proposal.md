## Why

Typing a time alone into the title of a task that already has a date replaces that date with today, or tomorrow once the time has passed (#2378). A task due Friday whose title becomes `Call Anna at 9` ends up due today at 09:00 instead of Friday at 09:00. The title editor parses the edit as a new quick-add line, so a time without a date resolves against today; the task's own date is lost.

## What Changes

- While editing a title, a time typed alone (no date phrase, no time that fixes its own date such as `in 2 hours`, no recurrence, no deadline) keeps the date the task already has when it is after the logical today, and sets only the time; a zoned due keeps its zone. The due chip shows that date before the edit is committed.
- A date, a day word (`friday`, `tomorrow`, `tonight`), a relative time, a recurrence or a deadline typed in the edit still sets the date, as now, and the due is never after a deadline typed in the same line (quick add too).
- A task due today, overdue or without a date keeps the quick-add rule: today, or the next day the time is still ahead, with the day start (quick-add-past-time-tomorrow).
- A repeating task keeps its current occurrence's date and its rule.

Out of scope: quick add itself beyond the deadline cap (a new task has no date to keep), routine runs (they create tasks and never edit a title; their `rollPastTime` off stays as it is), the date picker, the server's quick-add parser, the assistant and MCP tools, which take structured dates. Advances the ROADMAP's quick-add work (smart title tokens).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `natural-language-capture`: "Parsing while editing a title" says a time typed alone keeps the task's date.

## Impact

- `web/src/lib/nlp/parse.ts`: `ParseResult.dueTimeOnly`; `lineDue` never counts past a typed deadline, as `internal/quickadd/parse.go` (`parser.today`); one shared vector.
- `web/src/lib/nlp/edit.ts`: `onTaskDay`, `dueOnTaskDay`, `EditPlan.timeOnly`.
- `web/src/app/TitleField.tsx` (optional `due` prop for the chip), its callers in the task panel, the inline editor and Triage, and `web/src/app/titleEdit.ts`, which applies the plan to the stored task, so every title editor writes the kept date.
- `docs/quick-add.md`.
- No op, field or sync change: the write is the usual `due` field op.
