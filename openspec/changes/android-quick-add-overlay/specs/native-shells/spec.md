## ADDED Requirements

### Requirement: Android quick capture over the current screen

The Android shell SHALL open an internal translucent activity for a Quick Add widget or launcher shortcut, display the existing native quick-add sheet after receiving an unlocked preview, and return to the previous task on dismissal or a successful local save.

#### Scenario: Capture from the launcher
- **WHEN** a signed-in person opens the Quick Add widget or shortcut and the web engine supports native quick add
- **THEN** the panel uses the quick-add preview and intent, and a locally accepted addition closes the panel even when offline

#### Scenario: Save fails
- **WHEN** the engine rejects a save
- **THEN** the draft remains available for correction or retry

#### Scenario: Open the full app
- **WHEN** the person chooses More options or the preview is unavailable
- **THEN** the full app receives the current line or the original unresolved launch link

#### Scenario: Account unavailable
- **WHEN** the engine requires unlocking or signing in
- **THEN** the full app handles authentication and the capture activity keeps no persisted draft

#### Scenario: Dismiss without saving
- **WHEN** the person dismisses the sheet
- **THEN** the shell returns to the previous task and releases any web engine created for the panel

#### Scenario: An existing third-party launcher gesture opens capture
- **WHEN** a launcher starts the old floating-panel component with an explicit Quick Add link
- **THEN** a compatibility entry verifies the action and local capture path and forwards the request to the internal panel
- **AND** other actions, routes and parameters are discarded

#### Scenario: More options with an existing full editor
- **WHEN** a capture opens More options while the full app already has Quick Add open
- **THEN** a fresh editor displays the incoming line and its dismissed chips, and the previous capture's notes and Added announcement are cleared

#### Scenario: Configured Add task gesture
- **WHEN** a launcher opens a saved Add task link with a project, labels, priority or due date
- **THEN** the panel asks the signed-in engine to prepare the editable line and opens it above the launcher without navigating to a list or saving a task
- **AND** if the engine predates preset preparation, the panel can use its existing Quick Add picker choices
- **AND** if the engine cannot resolve the destination or requires authentication, the full app receives the original link
