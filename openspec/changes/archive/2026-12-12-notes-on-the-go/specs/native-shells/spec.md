## ADDED Requirements

### Requirement: Notes from the app icon and Siri
The Android and iOS apps SHALL offer "Voice note" among the app icon's quick actions, before "Change server", opening the notes page with the recording sheet up (`/notes?record=1`). The iOS app SHALL offer the App Shortcuts "New note", which opens a new note ready for writing (`/notes?new=1`), and "New voice note", which opens the recording sheet, each with a phrase that names the app and translations in every language the shell ships. These actions SHALL open the web app's addresses as the other quick actions do, reaching only the configured server's web app; the note is created by the web app, offline as usual, and recording starts only when the person taps record.

#### Scenario: Voice note from the icon
- **WHEN** a signed-in user long-presses the app icon and chooses "Voice note"
- **THEN** the app opens on the notes page with the recording sheet up, also when the app was not running

#### Scenario: New note through Siri
- **WHEN** the user says "New note in OpenTodo"
- **THEN** the app opens a new, empty note with the caret in it

#### Scenario: Before the first start
- **WHEN** the user chooses "Voice note" before any server is set
- **THEN** the first-run screen opens, and the notes page opens once the server is connected
