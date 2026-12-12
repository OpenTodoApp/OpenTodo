## ADDED Requirements

### Requirement: Note sources in the answer
Each successful call of `list_notes`, `search_notes` or `get_note` in an in-app assistant turn, on the server and on the device, SHALL add a source of kind `notes` holding the ids of the standalone notes the result returned, in its order (at most 50), and their total, under the same rules as the other tool sources. The answer SHALL show it as "Looked at n notes", or "No notes found" when the result held no standalone note; opening it SHALL list those notes' titles (an untitled note by its first line) from the device, each opening the note.

#### Scenario: Notes the answer used
- **WHEN** a consented user asks "what did I write about the tiles?" and the model calls `search_notes`, which returns two standalone notes and one task's note
- **THEN** the answer shows "Looked at 2 notes", which opens to the two notes, each opening its note
