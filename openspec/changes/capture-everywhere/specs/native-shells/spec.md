## ADDED Requirements

### Requirement: Add task tile on Android
The Android app SHALL offer a Quick Settings tile "Add task" that the user can place among the phone's quick settings. Tapping it SHALL collapse the panel and open the app's quick add with the keyboard up, on the list the app shows by default for the shortcut "Add task"; on a locked phone the system SHALL ask to unlock first. Before a server is set it SHALL open the first-run screen. The tile SHALL make no request of its own and SHALL show no task data; the task is created by quick add as any other, offline as usual.

#### Scenario: From any app
- **WHEN** the user is in another app, pulls down quick settings and taps "Add task"
- **THEN** OpenTodo opens with quick add and the keyboard up, and the line typed and sent is added as from the app's own add button

#### Scenario: Locked phone
- **WHEN** the phone is locked and the user taps the tile
- **THEN** the phone asks to unlock, then quick add opens

#### Scenario: Before the first start
- **WHEN** no server is set and the user taps the tile
- **THEN** the first-run screen opens
