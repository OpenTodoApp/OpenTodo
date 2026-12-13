# note-comments Specification

## Purpose
Remarks about the words of a shared note, kept next to those words until they are settled.

## Requirements

### Requirement: Commenting on a passage
In a standalone note of a project with more than one member, open for editing, selecting text SHALL offer Comment: a button beside the selection on a fine pointer, an item of the touch toolbar's More menu, and Cmd/Ctrl+Alt+M. Comment SHALL open a composer under the note showing the selected words; sending it SHALL create a thread whose first comment keeps the words (at most 500 characters) and up to 24 characters either side. Personal notes and task notes SHALL NOT offer Comment.

#### Scenario: Start a thread
- **WHEN** Ada selects "oak or stone" in the shared note "Kitchen plan", chooses Comment and sends "Oak, oiled?"
- **THEN** "oak or stone" is marked in the text and a thread with her comment and the quote shows under the note, for Bob too

### Requirement: Answering and resolving
Everyone who can see the note, viewers included, SHALL be able to reply to a thread and resolve or reopen it. A resolved thread SHALL fold under "Resolved (n)" and its words SHALL no longer be marked. A click on a marked passage SHALL show its thread; a click on a thread's quote SHALL select its words.

#### Scenario: Resolve
- **WHEN** Bob replies and then chooses Resolve
- **THEN** the thread moves under "Resolved (1)" and "oak or stone" is no longer marked, on every device

### Requirement: Passages that change
A passage SHALL be found by its words, preferring the occurrence whose surrounding text matches the stored context, so edits around it keep the mark on the same words. When the words are no longer in the note, the thread SHALL stay listed with its quote and nothing SHALL be marked.

#### Scenario: A line added above
- **WHEN** someone adds a paragraph above the commented line
- **THEN** the same words stay marked

### Requirement: Comments on notes in sync
A comment SHALL name exactly one parent, a task or a standalone note, fixed at creation; a note comment SHALL live in its note's scope with the rules of task comments, SHALL move with the note when its project is shared, SHALL be purged with the note, SHALL NOT appear in the project activity and SHALL notify nobody. `resolved_at` SHALL be writable by anyone who can see the comment.

#### Scenario: Someone outside the project
- **WHEN** a person who cannot see the note sends a comment on it
- **THEN** the comment is refused
