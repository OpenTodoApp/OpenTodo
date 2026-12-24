## ADDED Requirements

### Requirement: From a voice note to tasks
A voice note whose words are written down SHALL offer "Turn into tasks" in its menu when the assistant is available to the user. It SHALL open the assistant with the "Turn this into tasks" skill and the note's words as the message, ready to send; the assistant's proposal SHALL be reviewed and confirmed as any proposal of that skill, and nothing SHALL be created before the user confirms. The note SHALL stay as it is. Without the assistant, or before the words are written down, the item SHALL not be shown. The tasks the user confirms are created through the operation log like any assistant proposal, offline once confirmed.

#### Scenario: A walk's thoughts
- **WHEN** a voice note's words are "buy milk, call the bank on Monday, and book the dentist" and the user chooses Turn into tasks and sends
- **THEN** the assistant proposes three tasks, the bank call due Monday, and they are created only when the user confirms

#### Scenario: No assistant
- **WHEN** no assistant model is available to the user
- **THEN** the voice note's menu has no "Turn into tasks"
