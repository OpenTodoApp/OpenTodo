## Context

A note is a pair: `notes_doc` (a Yjs document) and `description`, its Markdown projection. `note-text-byte-cap` D3 lets the document travel alone when the projection is over the 64 KB value cap. On an encrypted account every content value must also fit `MAX_PLAINTEXT_BYTES` (48,000) before it is sealed (`checkEncryptedSize`), and a document `MAX_DOC_CHARS_ENCRYPTED`. The republish of a received note runs inside `applyOps`, after its rows are stored and before the sync exchange saves its cursor.

## Decisions

### D1: Automatic writes check the account's caps, and a republish never throws

`projectionFits(entity)` is the 64 KB value cap and, when the account encrypts and `description` is a content field, the plaintext cap; `docCap()` is the document cap of the account. `reconcileNote` and `foldAppends` take the predicate (default: the value cap, so their other callers are unchanged), and `withNotePairs` uses it for the doc-alone rule. `applyOps` hands its republish to `republishNotes`, which catches `DocTooLargeError` and `PlaintextTooLongError`: it retries note by note, so one note whose merge cannot travel (for example a union over the document cap) keeps the newer document, without the other device's edit merged into it, and does not hold back the others. Any other error still throws.

### D2: A replacement is refused while the document is ahead

Two options: make REST and MCP reads return the document's projection, or refuse a replacement written from an older projection. The server does not project Yjs documents and cannot read an encrypted one, so the first is neither cheap nor complete. A document and its projection written together share one clock; the document is newer than the stored projection only when it travelled alone. So in a strict batch (REST, MCP, server-side writers), an op on a note entity's `description` with no `notes_doc` op for the same entity in the batch is refused with `note_ahead` when the stored `notes_doc` is non-empty and its clock wins over the stored `description`'s. Devices' sync batches (non-strict) are unchanged: a device writes the pair. The check reads two rows by key. REST answers 409 `note_ahead`, MCP a tool error with that code; both name the way out: edit in the app, or append.

### D3: Shortening is saved as the document alone

`withNotePairs` refuses a local edit only when its projection does not fit and it is longer (UTF-8 bytes of the JSON string) than the projection of the stored document. Otherwise the edit goes as its document alone, as a republish does; when a later edit fits, the pair travels again. On an encrypted account, an edit that grows the note past the plaintext cap is still refused by `checkEncryptedSize` with its message.

## Data model

None. No op field, kind or limit changes. One refusal reason (`note_ahead`) and one REST error code.

## Risks

- A note whose merged document is over the document cap is not published: the published document is the newer one; the other device's edit is not merged into it. Before, such a batch was refused on every exchange.
- Interface budget: no screen changes; the editor's existing messages are reused.
