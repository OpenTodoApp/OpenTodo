# wear-companion Specification

## Purpose
TBD - created by archiving change wear-companion. Update Purpose after archive.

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
