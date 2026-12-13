## ADDED Requirements

### Requirement: New note from anywhere
The command palette's New note SHALL open the Stream's composer in a dialog over the current screen, with the same field, the same reading of `#project` and `@label` and the same draft. Saving SHALL create the note as the Stream does, with its Undo, and close the dialog; Esc SHALL close it and keep the draft. On the Notes page in Stream mode, New note SHALL focus the page's composer instead.

#### Scenario: A thought while planning
- **WHEN** the user is on Upcoming, opens the palette, picks New note, types `Ask about the tiles #home` and presses Cmd/Ctrl+Enter
- **THEN** a note "Ask about the tiles" in Home exists, the dialog closes and Upcoming is as it was

### Requirement: Dictation in the composer
Where quick add offers dictation, the Stream's composer SHALL show the same microphone in its tool row while the field has focus or text. Dictated words SHALL go in at the caret, keeping line breaks.

#### Scenario: Dictate a note
- **WHEN** the user selects the microphone in the composer and says a sentence
- **THEN** the sentence appears in the field at the caret, ready to save
