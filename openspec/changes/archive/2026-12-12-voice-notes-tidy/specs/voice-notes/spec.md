## ADDED Requirements

### Requirement: Tidy the words
In a standalone note the user can edit, where the server assistant is enabled, available and consented to and does not run on the device, a recording's player SHALL offer Tidy the words. It SHALL send one assistant turn about that note asking to fix punctuation and capitals, drop filler words, repetitions and false starts, and make paragraphs, keeping every fact, the language and each recording line in place, and SHALL show the proposed change for review before anything changes.

#### Scenario: Reviewed before applied
- **WHEN** the user chooses Tidy the words on a voice note
- **THEN** the assistant proposes the tidied text, and the note changes only when the user applies the proposal

#### Scenario: No assistant
- **WHEN** the assistant is off or not consented to
- **THEN** the player offers no Tidy the words
