# wear-companion Specification

## Purpose

Let a paired Wear OS watch display the phone’s local publications and send task and habit actions through the phone.

## Requirements

### Requirement: Phone pushes widget snapshots to paired Wear OS watches
When the Wear OS Data Layer transport is enabled on the phone app, every widget snapshot published by the web app MUST be synced to `/opentodo/snapshot`, and clearing widget data on sign-out MUST clear the synced snapshot.

#### Scenario: Watch receives today's tasks without signing in separately
- **WHEN** the phone app publishes a widget snapshot while paired with a Wear OS watch running the same applicationId
- **THEN** the watch receives `/opentodo/snapshot`, updates its stored snapshot, refreshes its Tile and Complication, and displays Today's tasks and count.

### Requirement: Watch actions execute through the phone's background op log
Completing a task or adding a task by voice on the watch MUST send `/opentodo/action` to the phone, which queues the action through the web app's op-log pipeline without writing database ops natively.

#### Scenario: User completes a task or adds one by voice on the watch
- **WHEN** the user taps a task circle or dictates a new task on the Wear OS app
- **THEN** the watch updates optimistically and sends a `complete` or `add` message to the phone, where `WearListenerService` executes it via `WidgetStore.complete` or `HiddenRun`.

### Requirement: Wear OS offers Material 3 Expressive Tiles, configurable Complications, and Quick Add options
The Wear OS companion app SHALL provide Material 3 Expressive Tiles with curved bottom EdgeButtons (Today, Habits, and configurable Custom View slots), per-slot configurable Watchface Complications plus a dedicated Quick Add Complication, and a Quick Add composer defaulting to Inbox while offering optional Date, Priority, Workspace, and Project selection.

#### Scenario: Composing a task with optional fields on the watch
- **WHEN** the user opens Quick Add from the app, a Tile EdgeButton, or the Quick Add Complication, enters a title, and optionally selects a date, priority, workspace, or project
- **THEN** the watch sends the composed quick-add line to the phone app, which creates the task through the web app's op log

### Requirement: Deliver watch actions reliably

Disconnected submissions SHALL be retained until acknowledged. A habit check-in SHALL be applied by the standalone companion. Network work SHALL wait for connectivity and report rejected edits.

#### Scenario: Disconnected quick add

- **WHEN** the watch reconnects after submitting a task offline
- **THEN** the task is delivered with its original identifier

#### Scenario: Check a habit before the logical day starts

- **WHEN** a watch user checks a habit before their configured start of day
- **THEN** the phone applies the action to the previous calendar date even if delivery happens later

#### Scenario: A large publication arrives

- **WHEN** a phone publication exceeds the inline Data Layer size limit
- **THEN** the watch receives the complete snapshot on update or when reading the cached publication

#### Scenario: A server rejects one edit

- **WHEN** the server permanently rejects an edit from the watch
- **THEN** the phone records the rejection and continues processing subsequent actions in order

#### Scenario: An edit starts from a partial snapshot

- **WHEN** a watch user renames a task
- **THEN** the phone updates only its title, preserving its due date, labels, project and priority

#### Scenario: Choose a destination on the watch

- **WHEN** a user chooses a workspace Inbox or a project in the watch composer
- **THEN** the phone saves the new task using its selected destination identifier and the original task identifier
