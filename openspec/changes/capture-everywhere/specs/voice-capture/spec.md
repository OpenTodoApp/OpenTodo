## ADDED Requirements

### Requirement: Spoken lines from the phone's assistants
A line that reaches the web app as speech from outside its own microphone (the iOS Add task intent and its Shortcuts action, a capture made by voice in a Shortcut, and the watch's new task) SHALL be marked as spoken by the shell. The web app SHALL normalise a spoken line with the spoken attribute normalisation, in the account's quick-add languages, before quick add reads it, and SHALL drop a leading request phrase ("remind me to", "add a task", "ricordami di", "aggiungi", "erinnere mich", "füge … hinzu" and their equivalents in each spoken-forms language) when words follow it. A line not marked as spoken SHALL be read exactly as typed. The task SHALL be created on the device through the operation log, so it is saved offline and converges like any quick-add task.

#### Scenario: Siri with a spoken priority
- **WHEN** the user tells Siri to add a task in OpenTodo and says "rotate tires on Monday priority two"
- **THEN** the task "rotate tires" is due next Monday with priority 2

#### Scenario: Request phrase dropped
- **WHEN** the watch sends the dictated line "remind me to call Marco tomorrow at nine"
- **THEN** the task is titled "call Marco" and due tomorrow at 09:00

#### Scenario: Typed line unchanged
- **WHEN** the user types "remind me to breathe" in quick add
- **THEN** the task is titled "remind me to breathe"

#### Scenario: Offline
- **WHEN** the phone has no network and Siri adds "buy stamps tomorrow"
- **THEN** the task is in the outbox, shows in the Inbox, and reaches other devices once the network returns
