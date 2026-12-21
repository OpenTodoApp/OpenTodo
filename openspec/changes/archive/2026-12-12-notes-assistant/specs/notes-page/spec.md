## ADDED Requirements

### Requirement: The assistant on the open note
Where the assistant is available on the server and the person consented, the command palette SHALL offer, while a standalone note is open, **Propose labels**, and, while text is selected in that note, **Shorten**, **Rephrase** and **Extend**. Each SHALL send the assistant a fixed instruction about the open note, naming the note by id and carrying the selected text as untrusted material, and SHALL show the proposal for review even where small changes apply without review. Nothing SHALL be offered where the assistant runs on the device.

#### Scenario: Shorten a passage
- **WHEN** the user selects a long paragraph in an open note, opens the palette and picks Shorten
- **THEN** the assistant opens with the request sent and proposes a change to that note that the user can review, apply or discard

#### Scenario: No selection
- **WHEN** a note is open with nothing selected
- **THEN** the palette offers Propose labels but not Shorten, Rephrase or Extend

### Requirement: Nearby notes
Under an open standalone note, the page SHALL show "Nearby": up to three other live standalone notes that share at least two distinctive words with it (words of four or more letters found in at most a fifth of the notes), the best first, computed on the device without the assistant. Templates, shelved notes and notes in the Trash SHALL not be offered. Nothing SHALL be drawn when no note qualifies.

#### Scenario: Related notes
- **WHEN** the open note mentions "terracotta tiles grout" and another note mentions "grout for the terracotta floor"
- **THEN** that note is listed under Nearby and opens when picked
