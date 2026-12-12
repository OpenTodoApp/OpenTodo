## Decisions

### D1 One reviewed turn
Tidy reuses the note commands of notes-assistant: `openAssistantWith({text, note, send: true, review: true})`, so the turn names the note, the model reads it with its tools and proposes `update_note` with the whole text, and the person reviews before anything changes. The instruction is English on purpose (it is for the model, which answers in the note's language) and names the recording lines so the embeds stay where they are.

### D2 Where it shows
On the player, beside Transcribe, only in a standalone note the person can edit and only where the server assistant can run; a task's notes and the on-device assistant are left out (the note commands do the same). It is offered whether the words came from live text, Transcribe or typing.
