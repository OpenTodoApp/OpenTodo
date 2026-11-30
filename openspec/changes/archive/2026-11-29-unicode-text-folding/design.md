# Design

## D1. Two entry points, one loop

The device folds in two ways, and the server must match each:

| Use | Device | Server |
| --- | --- | --- |
| Note search, reusable lists | `normalizeText`: NFKD, lower case, every `\p{M}` removed, `ς` as `σ` | `textutil.Fold` (+ `ς` → `σ` in `notesearch.Normalize`) |
| Quick-add vocabulary, Todoist dates | `normalize`: lower case, NFD, U+0300–U+036F removed, `ß` → `ss`, `‘’ʼ` → `'`, trailing `,;` dropped | `textutil.FoldWord` |

Both are one function, `fold(form, s, drop)`, over `norm.Form.String` with an ASCII fast path. Keeping the two mark sets exactly as the device has them is what keeps the shared vectors equal; merging them would change quick add for scripts with spacing marks.

## D2. Letters that do not decompose

NFD and NFKD leave `ł`, `ø`, `đ`, `ı` and `ß` whole. The device keeps them, and the bundled vocabularies are written with them (`poniedziałek`, `kasım`), so the server keeps them too. `ß` → `ss` stays a word-fold rule only, as on the device; note search keeps `ß`.

## D3. What changes for existing input

- **Todoist dates:** a fix. The reader now folds as the exported vocabulary was folded.
- **Quick add on the server:** precomposed letters outside Latin-1 and Latin Extended-A/B (Vietnamese `ễ`, `ḍ`) now fold as on the device; marks outside U+0300–U+036F are no longer removed, as on the device. The shared quick-add vectors are unchanged.
- **Note search and reusable lists on the server:** text outside the old table's blocks now folds as on the device. A query matches at least what it matched before in Latin, Greek and Cyrillic text, and now also what the device matches in other scripts.

## D4. Size and memory

`x/text/unicode/norm` adds its tables to the binary (measured in the pull request); no runtime memory beyond the static tables. No network calls, no other new module.
