## Why

`note-text-byte-cap` made the document of a note always sync and its `description` projection only when it fits the 64 KB value cap. Three paths around that rule still behave wrongly for a long note:

- On an account with end-to-end encryption a content value must fit 48,000 bytes of plaintext. The automatic republish of a received note checked the 64 KB cap only, so a projection between the two caps was refused after the received rows were stored, and the device's sync stopped moving forward on that batch.
- REST, MCP and the CLI read the last projection the server accepted. When the document travelled alone, that projection is older than the document, and a full replacement written from it did not account for the document's newer text.
- An edit that shortens a note still over the cap was refused like one that grows it, so it was not saved until the note fit again.

## What Changes

- **The cap that applies.** The projection-fits check of every automatic write (the republish of a received note, opening a note, folding appends) uses the account's cap: the 64 KB value cap, and on an encrypted account the 48,000-byte plaintext cap too. Folding appends uses the encrypted document cap as well. When the projection does not fit, the document travels alone, as before.
- **A republish never fails for size.** Applying received ops never throws because the merged note cannot be published: a note whose merge cannot travel keeps the newer document, the other device's edit not merged into it, and the other notes in the batch still go.
- **A replacement refuses when the document has newer text.** A REST or MCP write of `description` without `notes_doc` is refused with 409 `note_ahead` (MCP: `note_ahead`) while the stored `notes_doc` is newer than the stored `description`. The message says to edit the note in the app or to append. Appends, devices' own sync and writes that carry the document are unchanged.
- **Shortening a long note is saved.** A local edit whose projection does not fit is saved and sent as its document alone when it does not make the note longer; only an edit that grows the note past the cap is refused.

## Capabilities

### Modified Capabilities

- `rich-text-editing`: "Document size limits" adds the account's cap for automatic writes, the republish that never fails for size and the saved shortening; "Plain-text replacement checks the version" adds the `note_ahead` refusal.

## Impact

- **Web:** `web/src/lib/ops.ts` (`reconcileNote`, `withNotePairs`, `foldNote`, `applyOps` republish), `noteAppends.ts` (`foldAppends` takes the caps).
- **Server:** `internal/sync` (`ReasonNoteAhead`, checked in strict batches), `internal/httpapi` (409 `note_ahead`), `internal/agenttools` (tool error `note_ahead`).
- **Docs:** `docs/sync.md`, `docs/api.md`, `docs/mcp.md`, `docs/cli.md`, `docs/openapi.json` (the error code).
- No op field, schema or limit change. Encryption, keys and the envelope format are unchanged: only the size check before a value is sealed uses the cap that already applies.

## Out of scope

- Making REST and MCP reads return the document's projection: the server cannot read the document of an encrypted note, and does not project Yjs documents.
- Raising any limit.
- No ROADMAP.md item; this is a bug fix.
