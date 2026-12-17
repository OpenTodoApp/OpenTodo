## Why

Quick add reads a due date (`friday`), a deadline (`deadline friday`, `by friday`) and Someday, but no start date: a task that should not show before a day, or that begins at a set time, needs the task panel afterwards (#3028).

## What Changes

- A start word directly before a date sets the task's start instead of its due date: `Write report start friday 9am` → *Write report*, starts Friday at 09:00, no due date, with a start chip and a **Start** row in the command bar's Add mode.
- A time alone after the word starts today (`start at 9am`). Without a date or a time after it the word stays in the title (`Start the car`).
- Each language has its own words (`start`/`starts`; German `Beginn`, `beginnt`; French `début`; Spanish `inicio`; …), kept apart from the words that give a rule its first date (`every monday starting november 2` is unchanged).
- A line with a start and no due date takes no due date from Today or Upcoming.
- The web parser and its Go port (`internal/quickadd`: `ot add --natural`, routines, the quick-add parse route) change together, pinned by shared vectors that now compare the start.

Not a breaking change: `start` and `start_time` are existing task fields; no op, field or environment variable changes.

## Capabilities

### Modified Capabilities

- `natural-language-capture`: a new requirement, Start phrases.

## Impact

- `web/src/lib/nlp` (vocabularies, `matchStartAt`, the parse result), the chip and the Add mode row, `internal/quickadd` (the same, and `vocab.json`), `internal/httpapi/quickadd.go` (fields and chip), `internal/cli` and `internal/rules` (the start date), the shared vectors, `docs/quick-add.md`.
- No dependency; no size impact worth reporting.

Out of scope: a start time through `ot add --natural`, routines and the MCP tools (the REST and MCP task fields have no `start_time`), and a "from … to …" span phrase. Advances issue #3028 (no ROADMAP row).
