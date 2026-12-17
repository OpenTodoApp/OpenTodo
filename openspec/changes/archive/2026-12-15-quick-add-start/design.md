## Context

A task has `start` (null, `someday` or a date) and `start_time` (the wall time a dated start begins, `start-time`). Quick add sets `start` only to `someday`. Deadline words (`deadline`, `by`) already turn the following date into another field (deadlines D7, quick-add-by-deadline).

## Decisions

### D1. `startOnWords`, a start word before a date or a time

Each vocabulary gets `startOnWords`: English `start`, `starts`; German `start`, `beginn`, `beginnt`; French `début`, `commence`; Spanish `inicio`, `empieza`, `comienza`; Italian `inizio`, `inizia`; Portuguese `início`, `começa`; Dutch `start`, `begint`; Polish `start`, `początek`; Russian `начало`, `старт`; Turkish `başlangıç tarihi`; Latvian `sākums`, `sākas`. Directly before a date phrase they set the start to that date, and a time right after the date (`start friday 9am`, also with `at`) is the start time. Before a time alone they start today at that time (`start at 9am`). Anywhere else the word is text. Only the first start phrase counts; a later one is read as any other words.

The existing `startWords` (`starting`, `from`, `ab`, `da`, …) only give a rule its first date and stay as they are: `from` and `ab` read as text before a month (`invoices from September`), so they could not mean a task's start without changing lines that work today.

### D2. Like the deadline, but with a time

The start chip reads "Starts Friday 09:00" (the catalog's `Starts {date}`) with the start's icon; dismissing it keeps the words. A dated start is never parked: `someday` on the same line stays in the title. The start combines with a due date, a deadline, a rule and every token.

### D3. The view's day gives way

A line typed in Today or Upcoming that sets a start and no due date gets no due date from the view: `Essay start monday` in Today starts Monday instead of being due today and starting later. A line with both keeps both.

### D4. Two ports, one set of vectors

`internal/quickadd` reads `vocab.json`, written from the TypeScript vocabularies; `matchStartAt` is ported line for line and its result carries `startDate` and `startTime`. The shared vectors compare both when a case states the date, and the parse route returns `start` and `start_time` in its fields with a `start` chip in the account's language.

### D5. The start time only where a client can write it

The REST task fields and the MCP `create_tasks` items take `start` but not `start_time`, so `ot add --natural` and routines set the start date and leave the time unset. Adding `start_time` to those APIs is a separate change.

## Data model

None: `start` and `start_time` are existing fields written through `mutate()`. No dependency, no size change worth reporting.

## Interface budget

No new chrome: one more chip kind in the preview, and a **Start** row in the command bar's Add mode only when a line sets it (like Deadline). Task properties shown by default do not change.
