# Proposal

## Why

The assistant can already read notes (`list_notes`, `search_notes`, `get_note`) and change them (`update_note`), but an answer does not show which notes it read, and nothing in a note offers the assistant's help. Notes that say related things sit apart unless the person links them.

## What Changes

- **Notes in an answer's sources**: a call of `list_notes`, `search_notes` or `get_note` adds a source line, "Looked at n notes", that opens to the standalone notes it returned, each opening the note.
- **The assistant on the open note**: with a standalone note open, the command palette offers **Propose labels**, and with text selected in the note **Shorten**, **Rephrase** and **Extend**. Each sends the assistant one bounded instruction about the open note, the selected passage as untrusted material; the answer is the usual change set, always shown for review, so nothing changes before Apply and Undo puts it back.
- **Nearby**: under an open standalone note, up to three other notes that share the most distinctive words with it, computed on the device. Nothing is drawn when none share enough.

Limits: the commands follow the assistant's own (off unless the owner turned it on, the person consented, the provider the owner configured); they are not offered where the assistant runs on the device (end-to-end encrypted accounts, where note search is not available). Nearby uses no assistant.

Not **BREAKING**: no schema change; the turn request gains an optional `note` field.

Advances the ROADMAP item "Notes area".

## Capabilities

### Modified Capabilities

- `assistant-blocks`: new requirement "Note sources in the answer".
- `notes-page`: new requirements "The assistant on the open note" and "Nearby notes".

## Impact

- Server: `internal/assistant` (SourceOf, the turn's open note), `internal/httpapi/assistant.go`.
- Web: assistant sources, the palette, `NotesEditor` (the selection), a new `NearbyNotes`, locales.
- Docs: notes help.
