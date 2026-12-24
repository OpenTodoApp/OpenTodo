## ADDED Requirements

### Requirement: From a voice note to tasks
The commands of an open note, a voice note's included, SHALL offer "Turn this into tasks" when the assistant on the server is available to the user and consented. It SHALL send one turn about the note with the "Turn this into tasks" skill; the assistant's proposal SHALL always be shown for review, and nothing SHALL be created before the user applies it. The note SHALL stay as it is. Without the assistant the command SHALL not be shown. The tasks the user applies are created through the operation log like any assistant proposal.

#### Scenario: A walk's thoughts
- **WHEN** a voice note's words are "buy milk, call the bank on Monday, and book the dentist" and the user chooses Turn this into tasks
- **THEN** the assistant proposes three tasks, the bank call due Monday, and they are created only when the user applies them

#### Scenario: No assistant
- **WHEN** no assistant model is available to the user, or it runs on the device
- **THEN** the note's commands have no "Turn this into tasks"
