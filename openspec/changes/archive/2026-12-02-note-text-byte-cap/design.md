## Context

A note is a pair: `notes_doc` (a Yjs document, at most 256 KB encoded) and `description`, its Markdown projection, an ordinary value of at most 64 KB (`MaxValueBytes`, the JSON value's bytes). `invalid-op-ends` ends a refused `invalid` op on the device: its clock is forgotten and the server's value wins. The rule "an unpaired, older `description` that differs from the document is re-projected" (`reconcileNote`) then sees the stale projection and publishes the pair again, which the server refuses again. Each round is a new op, so the outbox never holds the same op twice; the loop is regenerated, not re-sent.

## Decisions

### D1: Refuse, never truncate

Two ways keep the pair consistent: refuse a pair whose projection does not fit, or cut the projection to fit. A cut projection is what REST, MCP, the export and older clients read, and a replacement written from it (`update_note`, `PATCH` with `If-Match`) folds back into the document and drops the cut text. Refusing loses nothing: the document keeps every word, an append that does not fit stays pending and is shown by every plain-text reader, and the person sees the existing "This note is too large to save" message, which the editor already shows by byte size. The editor's own limit (`usage` in `NotesEditor.tsx`) already counts the projection in bytes and needs no change.

### D2: Measure as the server does

`textValueBytes(s)` is `TextEncoder` over `JSON.stringify(s)`, the bytes `Validate` compares with `MaxValueBytes`. `withNotePairs`, `reconcileNote` and `foldAppends` use it. The server's append check counts `length(CAST(value AS BLOB))`: SQLite's `length()` of a TEXT value counts characters.

### D3: Automatic writes never publish a refused pair

`reconcileNote` returns nothing to publish when the projection would not fit, and `foldAppends` skips an append whose fold would not fit and returns nothing when the result would not fit. So a received document, opening the note and folding appends never produce an op the server would refuse, and a note already over the cap stops looping on every device that runs this build. A concurrent merge whose union would not fit is not republished either; before, it threw inside the apply of received ops.

## Data model

None. No op field, kind or limit changes.

## Risks

- A note over the cap stays readable on devices but its server projection is the last accepted one until the note is shortened. Plain-text readers then show that projection with its pending appends.
- Interface budget: no screen changes; the message is the existing one.
