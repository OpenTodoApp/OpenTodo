# Design

## D1. Note sources

`SourceOf` (server) and `sourceOfResult` (device) read `notes[]` of `list_notes` and `search_notes` and `note` of `get_note`, keeping the rows whose `kind` is `note`: a task's or project's note already has its own task or project line, and ids stay plain ids. The source's kind is `notes`; the line reads "Looked at n notes" or "No notes found", and its rows open the note.

## D2. The open note in a turn

The turn request gains `note`, the id of the standalone note open on screen, sent only by the note commands. The system prompt then says "The open note's id is …; read it with get_note". Like `selected`, the id is checked against the id pattern; it carries no text.

## D3. The commands

Offered in the palette's commands for the open note when the assistant is available on the server and the person consented (`mode` is not `device`). Each opens the assistant with a constant English instruction (an instruction to the model, which answers in the note's language), `note`, `send` and `review`:

- Propose labels: "Propose up to three labels for the open note: existing labels first, a new one only when none fits. Change nothing else."
- Shorten, Rephrase, Extend (only with a selection): "Shorten (Rephrase, Extend) the passage in the pasted text inside the open note, keeping its meaning and language, then propose update_note with the whole text changed only there." The passage travels as `pasted` (untrusted material, at most 4,000 characters).

The editor records its latest selection (entity, id, text) in a tiny module store on every selection change; the palette reads it for the open note, so opening the palette, which takes focus, does not lose it.

## D4. Nearby

A pure function over the workspace's live standalone notes (not templates, not shelved, not in the Trash): words are runs of letters or digits of at least four characters after `normalizeText` and `stripMarkdown`; each shared word weighs `log(N / df)`; a note needs two shared words that appear in at most a fifth of the notes, and the three best are shown, highest first. Under an open note, after Tasks from this note, titled "Nearby". Computed with the snapshot the Notes page already holds.
