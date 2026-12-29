## Why

People who write times with a dot type `Task XYZ today 17.00` and expect a task due today at 17:00 (#3870). Today a dotted time counts only after an "at" word (`at 17.00`) or with an hour word, so the line keeps `17.00` in the title and the task is due today without a time.

## What Changes

- A dotted time `H.MM` (`17.00`, `9.30`) directly after a date phrase (`today 17.00`, `tomorrow 9.30`, `friday 8.15`) sets the due time, as `17:00` already does there.
- Anywhere else a dotted number stays text, as now: `Buy 2.50 milk`, `Read chapter 4.20 tomorrow`.
- The web parser and the server's parser (API, MCP, email, CLI) read it the same way; shared vectors cover it.

## Capabilities

### Modified Capabilities
- `natural-language-capture`: a dotted time right after a date sets the due time.

## Impact

`web/src/lib/nlp/dates.ts`, `web/src/lib/nlp/parse.ts`, `internal/quickadd/dates.go`, `internal/quickadd/parse.go`, the shared `quickadd.vectors.json`, the quick-add guide. No op, no field, no sync change. Advances no ROADMAP.md item.
