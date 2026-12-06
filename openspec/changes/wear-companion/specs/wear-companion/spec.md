# wear-companion Specification

## ADDED Requirements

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
