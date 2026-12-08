# Design

## Context

- The quick-add grammar has two ports that must stay identical: the web module `web/src/lib/nlp` and the Go package `internal/quickadd` (the parse route, `ot add --natural`, `ot add --remind`). Two shared files pin them together: `web/src/lib/nlp/quickadd.vectors.json` which is run by both test suites and `internal/quickadd/vocab.json` which is written from the TypeScript vocabularies by `npm run nlp:vocab`, so Go never hand-edits words.
- A reminder phrase is a reminder word (e.g. `remind me` for English, `erinnere mich` for German) plus a body: an offset (`30 min before`) or a moment (`at 9`, `tomorrow at 9`). `parseReminderAt` picks the body, `Resolve`/`resolveReminder` resolves it against the task's final due, and the result is stored as a reminder op (`kind: "relative"`, `offset_minutes`).
- Offset 0 already exists. The panel's presets include "at due time", the chip renders `describeOffset(0)` as "at due time" in every bundled language, delivery is due time plus offset, and `remind me at 9` in the Today view already produces offset 0 through the view's default due. The default-reminders vectors treat 0 as a valid default as well. The change is one missing phrase in the grammar.

## Goals / Non-Goals

- Goals: one typed phrase per language that stores the zero-offset relative reminder, both ports parsing it, and the undated case waiting like any offset.
- Non-Goals: no new chip wording, no change to how reminders are stored, delivered or synced, no phrases without a reminder word, no editing existing reminders from the line.

## Decisions

**D1. It stores as offset 0, not a fixed time.**
`kind: "relative"`, `offset_minutes: 0`. The reminder follows a reschedule and carries over on a recurring task, which is also what the panel preset and the default reminder store.
- Alternative: an absolute reminder at the due instant. Rejected: it stores the clock time the line happened to carry, so moving the task leaves the reminder behind, and the moment grammar (`remind me at 19:00`) already covers a fixed time.
- Alternative: refuse the phrase when the line has no time. Rejected: an offset without a due date already has defined behavior (no firing time, "needs a due date"); a second refusal path is not needed.

**D2. A third body kind, checked before the others.**
`parseReminderAt` gains a branch: the longest `dueTimeWords` phrase across the active vocabularies at the body position returns offset 0. The check cannot collide with the other bodies, because no due-time phrase starts with a count, a unit, a compact duration or a time in any bundled language. The reminder word stays required, like every body, so `at due time` alone stays in the title.
- Alternative: check due-time only when offset and moment both fail. Rejected: the order would then depend on per-language vocabulary details.
- Alternative: accept the phrase without `remind me`. Rejected: `due` is an English before-word and `at` an at-word, so a bare phrase could swallow ordinary titles; a reminder word with no body stays literal today.

**D3. One short phrase per language.**
The list: `at due time`, `zur fälligkeit` with `bei fälligkeit`, `à l'échéance`, `alla scadenza`, `a la hora`, `na hora`, `op de vervaldatum` with `bij de deadline`, `bitiş zamanında` with `bitiş anında`, `kiedy przyjdzie czas`, `в срок`. English and Turkish are verified by a speaker while the rest aren't.
German and Turkish each list both spellings. `normalize()` turns `ä` into `a`, not `ae`, and leaves the dotless `ı` alone, so `zur fälligkeit` and `zur faelligkeit` are different words to the parser; `remindWords` lists both Turkish forms for the same reason. Every other accent folds, so one entry per phrase is enough elsewhere.
`npm run nlp:vocab` exports the list into `internal/quickadd/vocab.json`, the Go `Vocab` struct gains `DueTimeWords []string`, and the Go `parseReminderAt` mirrors D2. Five shared vectors (a timed task, an undated task, a line where the phrase stays literal, a German line, a Russian line) make the parity testable.
- Alternative: reuse the chip's catalog string per language. Rejected: those are display labels (`zur Fälligkeitszeit`), longer than what a person types.
- Alternative: a moment with a sentinel time. Rejected: a fake clock time would pass through every layer that resolves moments, for the same stored result.

**D4. The CLI names the phrase where it names the others.**
The `--remind` help and the usage error list `at due time` beside `30 min before` and `at 9`; `go test ./internal/cli -update` rewrites `testdata/schema.golden.json`. Nothing else in the CLI changes: `quickadd.ParseReminder` and `--natural` follow the shared grammar.

## Risks / Trade-offs

- [A title that wants the words literally, e.g. `Explain remind me at due time`, is parsed anyway] → Same behavior as every reminder phrase today; dismissing the chip keeps the words in the title.
- [A language's phrase could read oddly to a native speaker, since only English and Turkish are speaker-verified] → The proposal states which languages are verified, and a variant later is one vocab entry, not a schema change.

## Data model and size

No op field changes: the reminder op, entity and routes are untouched; a parsed phrase only picks existing values. Offline and convergence behavior are the ones offsets already have: the phrase parses locally, the reminder op syncs like any reminder, and a relative reminder follows the due date per field on every device.
No new dependency and no route; the web bundle moves by a few vocab strings, the container image not at all.
No screen changes: the chip already renders the state, so the interface budget is untouched.
