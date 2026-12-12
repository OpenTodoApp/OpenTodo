## Context

The notes assistant (`notes-assistant`) runs bounded, reviewed turns about notes with the existing proposal flow. The weekly review has a Notes step (`notes-resurface` D7).

## Goals / Non-Goals

**Goals:** one button in the review that turns the week's notes into a summary note and proposed tasks, reviewed before anything changes.

**Non-Goals:** a summary without the assistant; a scheduled or automatic summary; summarising task or project notes.

## Decisions

### D1 Which notes
Standalone notes of the current workspace, daily notes included, changed (title, text, labels or project) on one of the last seven logical days, today included; not deleted, templates or shelved, and not empty. Newest first. Read locally, so the button and its count work offline.

### D2 What the assistant reads
The client sends the notes as one pasted text (untrusted, as Shorten and Rephrase do): each note under `## title (?note=id)`, its text cut at 3,000 characters, at most 24,000 characters in all, with a count of notes left out. This avoids a tool round trip per note and fits small local models. The instructions are in English for the model; the note's title and its "Open questions" heading are passed in the app language, and the model writes in the notes' language.

### D3 Where and when
In the Notes step, above the Resurface queue, in its own chunk; shown only when the assistant is on the server, enabled, available and consented (as the note commands), and at least one note changed this week. The turn always shows its proposal for review.

## Risks / Trade-offs

- A model may propose tasks that exist → the prompt asks it to check with `search_tasks`; the review lets the person drop any.
