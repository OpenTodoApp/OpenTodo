# Proposal

## Why

The server folds accents with three hand-written tables: a 212-line copy of NFKD for a few Unicode blocks (note search and reusable lists), a Latin table for quick add, and a Latin-1 replacer for Todoist dates. They disagree with each other and with the device:

- **Todoist dates in Polish and Turkish are not read.** The date vocabulary is folded with NFD, but the reader folds only Latin-1 accents, so `12 października`, `dziś`, `środa`, `3 Şubat` and `Çarşamba` import without a due date.
- **Note search on the server differs from the device outside the table's blocks.** Korean syllables, Japanese voiced kana, halfwidth katakana, CJK squares, Arabic presentation forms, circled numbers and precomposed Devanagari nukta letters (such as `क़`) fold on the device (NFKD) but not on the server, so `search_notes`, `ot notes search` and reusable-list matching can miss what the Notes page finds.

`golang.org/x/text/unicode/norm` (BSD-3, the Go team, already in `go.sum` through `x/crypto`) is the full Unicode normalization the web app gets from `String.prototype.normalize`.

## What Changes

- **One fold.** `internal/textutil` gains `Fold` (NFKD, lower case, combining marks removed: note search and reusable lists) and `FoldWord` (the quick-add vocabulary's fold: NFD without U+0300–U+036F, `ß` as `ss`, typographic apostrophes, trailing `,;`: quick add and Todoist dates), both on `x/text/unicode/norm`. The three tables go.
- **Todoist dates read every accent the vocabulary folds**, so Polish and Turkish dates import with their due date.
- **Note search on the server matches the device in every script**, pinned by new shared vectors.
- Letters that no normalization form decomposes stay whole, as on the device: `ł`, `ø`, `đ`, `ı` (the vocabularies spell `poniedziałek` and `kasım` with them), and `ß` in note search.

Out of scope: changing how the device folds (the web app keeps `normalizeText` and `normalize` unchanged); folding `ł`, `ø` or `đ` to plain letters, which would need the device to change too.

Advances no ROADMAP item; it fixes the Todoist import for Polish and Turkish exports.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `standalone-notes`: One search grammar for scripts and assistants: the server matches as the device does in every script.
- `data-import`: Todoist dates: accented Polish and Turkish dates are read.

## Impact

- `internal/textutil` (new `fold.go`, shared `testdata/fold.vectors.json`), `internal/notesearch` (`fold.go` deleted), `internal/quickadd/vocab.go`, `internal/importer/todoistdate.go`, `internal/reuse` (comment).
- `web/src/lib/noteSearch.test.ts` (the Go-table check becomes shared vectors), `web/src/lib/nlp/vocab.test.ts` (reads the word vectors). No web behaviour change.
- New direct dependency `golang.org/x/text` v0.44.0 (already in the module graph through `x/crypto`); `golang.org/x/sync` moves from v0.24.0 to v0.25.0 as `x/text` requires.
- No API, op, schema or stored-data change.
