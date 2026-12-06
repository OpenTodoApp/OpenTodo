# Spec Delta

## ADDED Requirements

### Requirement: Floating Quick add overlay from Home Screen shortcut
When the user invokes the **Add task** quick action from long-pressing the OpenTodo app icon on the Android Home Screen while a server is configured, the app SHALL display a floating translucent quick-add overlay directly over the Home Screen without opening or loading `MainActivity` behind it. The overlay SHALL focus its text input with the keyboard raised immediately, follow light and dark system themes, and dismiss cleanly back to the Home Screen on Back or tapping outside the sheet. Submitting a non-empty task on a non-encrypted account SHALL enqueue the existing background quick-add run (`HiddenRun.enqueueQuickAdd`) so the web app parses and stores the task as an offline-safe local-first operation that converges through the op log on sync, and SHALL dismiss the overlay immediately without opening the full app. On an encrypted account where a background run cannot hold the account key, submitting SHALL open `MainActivity` with the typed text prefilled so nothing typed is lost. When no server is configured yet, invoking **Add task** SHALL open `MainActivity` for setup.

#### Scenario: Capture a task from the Home Screen without loading the app
- **WHEN** a server is configured on a non-encrypted account and the user long-presses the OpenTodo icon, taps **Add task**, types "Buy milk tomorrow" and submits
- **THEN** the quick-add overlay appears directly over the Home Screen without loading `MainActivity`, dismisses immediately on submit, and saves "Buy milk" due tomorrow in the background through the web app's op log

#### Scenario: Dismiss overlay back to Home Screen
- **WHEN** the user opens the quick-add overlay from the app-icon shortcut and taps outside the card or presses Back
- **THEN** the overlay closes immediately back to the Home Screen without opening the full app or leaving an entry in Recents

#### Scenario: Offline capture converges on sync
- **WHEN** the device is offline and the user submits a task through the quick-add overlay
- **THEN** the background run stores the task locally as an operation and syncs it to the server once connectivity returns

#### Scenario: Encrypted account preserves typed text
- **WHEN** the account uses end-to-end encryption and the user submits text in the quick-add overlay
- **THEN** the app opens `MainActivity` at `/?add=<text>` with the typed text prefilled rather than dropping it
