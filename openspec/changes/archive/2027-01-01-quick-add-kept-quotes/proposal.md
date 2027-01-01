## Why

Quick add removed every pair of double quotes from a title, so `Fix the "Save" button` was saved as `Fix the Save button` (#4069). The quotes are there to stop words being read as a date or a project; most quotes in a title protect nothing.

## What Changes

- A pair of quotes is removed only when the words inside would otherwise be read as something. Other quotes stay in the title. Web and server parsers alike, shared vectors.

## Impact

- `web/src/lib/nlp/parse.ts`, `internal/quickadd/parse.go`, `web/src/lib/nlp/quickadd.vectors.json`, `docs/quick-add.md`.
