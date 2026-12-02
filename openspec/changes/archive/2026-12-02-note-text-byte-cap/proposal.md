## Why

A note whose Markdown projection is over 64 KB in UTF-8, while its document is under 256 KB, makes every device send a refused change about once a second, forever. Non-Latin text gets there first: it takes two or three bytes per character, and the client measured the projection in UTF-16 code units while the server counts bytes. A plain-text writer that only appends (MCP `append_to_note`, the CLI, the append routes) grows a note this way, because the server also counted the stored projection in characters when it checked an append.

The loop: a device folds the append and publishes the document with its projection. The server stores the document and refuses the projection as `invalid` (it ends on the device, as `invalid-op-ends` says). The device's projection is now older than its document, so the next device that receives the document re-projects it and publishes the pair again, with a new op id and timestamp, which is refused again. Two devices keep doing this to each other. Clearing one device's data does not help.

## What Changes

- **One unit.** The web app measures a projection the way the server does: its JSON string in UTF-8 bytes. A local edit whose projection would be over 64 KB is refused before any op exists, with the existing "This note is too large to save" message.
- **No automatic pair the server would refuse.** The document always travels, the projection only when it fits: a merge of concurrent edits whose projection would be over the cap is published as its document alone, a re-projection over the cap publishes nothing, and an append that would push the projection over stays pending, readable through REST, MCP and the CLI.
- **The server counts bytes for appends.** The append check (projection plus pending appends at most 64 KB) counts the stored values in UTF-8 bytes, so `append_to_note` is refused with `too_large` ("the note would become too long") before a note gets there.
- Existing notes stop looping once a device runs this build: the refused change ends as before and is no longer generated again. No manual step.

## Capabilities

### Modified Capabilities

- `rich-text-editing`: "Document size limits" adds the projection cap in UTF-8 bytes and the rule that no device publishes a pair over it; "Appended text merges into the document" counts bytes and keeps an append pending when its projection would not fit.

## Impact

- **Web:** `web/src/lib/docfields.ts` (`textValueBytes`, `fitsTextValue`), `ops.ts` (`withNotePairs`, `reconcileNote`), `noteAppends.ts` (`foldAppends`).
- **Server:** `internal/sync/appends.go` (`checkAppend` counts bytes).
- **Docs:** `docs/sync.md`.
- No op, schema or limit change. `MaxValueBytes` and `MaxDocBytes` stay as they are: the projection is an ordinary value that every plain-text reader receives whole.
- End-to-end encrypted notes are unchanged: their caps live where values are encrypted.

## Out of scope

- Raising any server limit.
- A plain-text view of a note already over the cap: its projection on the server stays the last one accepted until someone shortens the note.
- No ROADMAP.md item; this is a bug fix.
