## Context

A note is a pair: `notes_doc` (a Yjs document, at most 256 KB encoded) and `description`, its Markdown projection, an ordinary value of at most 64 KB (`MaxValueBytes`, the JSON value's bytes). `invalid-op-ends` ends a refused `invalid` op on the device: its clock is forgotten and the server's value wins. The rule "an unpaired, older `description` that differs from the document is re-projected" (`reconcileNote`) then sees the stale projection and publishes the pair again, which the server refuses again. Each round is a new op, so the outbox never holds the same op twice; the loop is regenerated, not re-sent.

## Decisions

### D1: Refuse, never truncate

Two ways keep the pair consistent: refuse a pair whose projection does not fit, or cut the projection to fit. A cut projection is what REST, MCP, the export and older clients read, and a replacement written from it (`update_note`, `PATCH` with `If-Match`) folds back into the document and drops the cut text. Refusing keeps every word: a local edit over the cap is refused with the existing "This note is too large to save" message (which the editor already shows by byte size), an append that does not fit stays pending and is shown by every plain-text reader, and a merge of concurrent edits still syncs its document (D3). The editor's own limit (`usage` in `NotesEditor.tsx`) already counts the projection in bytes and needs no change.

### D2: Measure as the server does

`textValueBytes(s)` is `TextEncoder` over `JSON.stringify(s)`, the bytes `Validate` compares with `MaxValueBytes`. `withNotePairs`, `reconcileNote` and `foldAppends` use it. The server's append check counts `length(CAST(value AS BLOB))`: SQLite's `length()` of a TEXT value counts characters.

### D3: The document always travels, the projection only when it fits

A device's automatic writes are the republish of a received note (`applyOps`), opening a note (`foldNote`) and folding pending appends. `applyOps` stores the last-writer-wins document in the row; the union with the losing edits lives only in what it republishes. So when the projection of a merge that added to the document would not fit, `reconcileNote` returns the document alone, and the republish batch (`mutateMany` with `docAlone`) lets `withNotePairs` drop a projection that does not fit instead of refusing the batch. The result is the state D1 accepts for a note over the cap: a document ahead of an older projection. The next device to receive it merges nothing new, and a re-projection alone (`reconcileNote` without new content) publishes nothing, so devices settle. `foldAppends` checks the projection once, after folding: when it would not fit, it folds nothing and every append stays pending. A local edit never takes the `docAlone` path.

## Data model

None. No op field, kind or limit changes.

## Risks

- A note over the cap stays readable on devices but its server projection is the last accepted one until the note is shortened. Plain-text readers then show that projection with its pending appends.
- Interface budget: no screen changes; the message is the existing one.
