# Quick-add vocabularies load with their language

## Why

The first load carries the quick-add vocabulary of all thirteen languages (about 11 KB gzip), though a person reads one or two. The budget has 1 KB of room left, and the pull requests waiting for 1.30.0 add about 7 KB together.

## What Changes

- English stays in the first load. Every other vocabulary is a chunk of its own (`web/src/lib/nlp/vocab/index.ts`), loaded once its language is among the active quick-add languages, as the Chinese segmenter already is (#3288).
- The shell starts the active languages' load when it mounts, and so does every place that resolves the quick-add languages, so the first line typed or handed over by a native shell reads them. A language still loading joins from the next call on; until then the line is read with the vocabularies already there, English always.
- Which languages have a vocabulary, the settings' validation and the numeric date order of a language no longer need its vocabulary loaded.
- The service worker precaches every chunk, so quick add keeps working offline.
- Budget: first load 607 → 604 KB (measured 595.2 KB): the room is kept for the pull requests waiting for 1.30.0, which measure about +7 KB together.

Server-side quick add (`internal/quickadd`) is unchanged. No op field, no route, no environment variable.

ROADMAP.md: none.

## Capabilities

### Modified Capabilities

- `natural-language-capture`: a new requirement, "Vocabularies load with their language".
