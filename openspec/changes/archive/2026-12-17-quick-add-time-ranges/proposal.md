# Time ranges in quick add

## Why

Typing `Chinese Final Exam 6:25 pm - 9 PM` picks up 18:25 and leaves `- 9 PM` in the title, so people work out the length themselves and type `+2h35` (#3112). A calendar block takes its length from the estimate, so a range is the natural way to say both.

## What Changes

- A dashed time range in a quick-add line (`15:00-16:30`, `15-16`, `3-4pm`, `3pm-4:30pm`, `9:30–11`; a hyphen or an en dash, spaces or not) sets the due time from its start and the estimate from its length.
- `am`/`pm` on one end counts for the other when that keeps the start first (`3-4pm` is 15:00–16:00, `11-1pm` 11:00–13:00).
- An explicit estimate token in the line (`+2h`, `30m/2h`) wins over the range's length.
- A range that would end at or before its start (past midnight) is not a range and stays text. Two bare hours are a range only after an "at" word or when the end is 13 or later, so `3-4 tomatoes` stays text; a dashed pair that is a date in the line's date order stays a date.
- The preview shows the due chip and the estimate chip over the range's words; dismissing either keeps the whole range as text.
- The TypeScript parser and the Go port change together, with shared vectors.

No new setting, op field, route, dependency or connector word. Not **BREAKING**.

## Out of scope

- Word connectors (`6:25 pm to 9 PM`, `von 15 bis 16`): a dash reads the same in every language; words differ per language.
- Ranges across midnight and ranges with a date on each end.
- A separate end time on the task: the end is the start plus the estimate.

ROADMAP.md: none (an extension of `natural-language-capture`).

## Capabilities

### Modified Capabilities

- `natural-language-capture`: a new requirement "Time ranges".

## Impact

- `web/src/lib/nlp/dates.ts`, `web/src/lib/nlp/parse.ts`, `internal/quickadd/dates.go`, `internal/quickadd/parse.go`, `web/src/lib/nlp/quickadd.vectors.json`; `docs/quick-add.md`; `changelog.d/Added/quick-add-time-ranges.md`.
