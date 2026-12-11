# Spec Delta

## ADDED Requirements

### Requirement: Habit widget
The Android app SHALL offer a resizable **Habit** home-screen widget that tracks one chosen habit per widget instance. Adding the widget SHALL ask which habit it tracks (`HabitPickActivity`, also reconfigurable from the launcher), storing the choice on the device only (never synced as an operation, forgotten when the widget is removed or the user signs out). The widget SHALL read only the habits published by the web app through `publishWidget` and stored in private device storage, follow the system light and dark theme, and never make network requests of its own. The widget SHALL adapt its layout to its resized dimensions: a compact 1×1 tile where tapping toggles today's check-in; a wide/medium card with a dedicated check-in toggle button, habit title, streak or daily progress (tapping title/card opens `/habits/<id>` in the app), and a 7-day dot strip when wide enough; and a tall/large card (2×2 and larger) displaying a 4-week (28-day) history grid alongside the header and toggle button. When the publication lists `habit-check` in `actions`, tapping the toggle SHALL immediately reflect the checked or unchecked state locally in the widget, queue the dated action on the phone, and schedule a background run that requires a connected network. The worker SHALL submit the action to the existing signed-in habit log endpoint and use the web app’s habit action as a compatibility fallback. Offline check-ins SHALL remain queued until connectivity returns and converge through the op log, and unconfirmed optimistic toggles SHALL expire after 30 minutes. Changes made in the app or synced from other devices SHALL update the widget on the next publication, and the widget SHALL advance today's state at the app's logical day start. While an encrypted account is locked, the web app SHALL publish only each habit's id, checked state and streak without title, unit or day history, and the widget SHALL hide titles, history and toggle actions while asking the user to unlock the app when picking a habit.

#### Scenario: Pick a habit and check in from the home screen
- **WHEN** the user adds a Habit widget, selects "Meditate", and taps its check button
- **THEN** the widget immediately shows "Meditate" checked for today with an incremented streak, and the background worker submits the check-in through the op log so other devices see it after sync

#### Scenario: Untick today's check-in from the widget
- **WHEN** "Meditate" is already checked for today and the user taps its check button in the widget again
- **THEN** the widget immediately shows it unchecked for today and the background worker submits the cleared state for that date

#### Scenario: Synced change from another device
- **WHEN** the user checks in "Meditate" on another device and the phone syncs and republishes widget data
- **THEN** the Habit widget updates to reflect the checked state, streak and history grid

#### Scenario: Offline toggle converges on reconnect
- **WHEN** the phone is offline and the user toggles a habit in the Habit widget
- **THEN** the widget reflects the toggle immediately, the phone keeps the dated action in its local queue, and the worker submits it through the op log once the device reconnects

#### Scenario: Resize from 1×1 to 2×2
- **WHEN** the user resizes a Habit widget from 1×1 to 2×2 on the home screen
- **THEN** the widget redraws from the compact single-tap tile into the expanded layout showing the title, streak, check toggle button and 4-week history grid

#### Scenario: Locked encrypted account
- **WHEN** the encrypted account is locked
- **THEN** the Habit widget shows no habit title, no history dots and no toggle action, and the habit picker asks the user to unlock OpenTodo

#### Scenario: 2×1 horizontal layout preserves readable title and streak
- **WHEN** the user places a single Habit widget in a 2×1 home-screen slot (`minWidth >= 100dp` and `minHeight < 110dp`)
- **THEN** the widget uses its horizontal wide layout so the habit title and streak sit cleanly beside the check button without clipping, showing the 7-day dot strip only when width and height allow

#### Scenario: Optional tiny-habit check-in button
- **WHEN** the user enables the optional Tiny Habit button in `HabitPickActivity` (off by default) and taps it in the single Habit widget
- **THEN** the widget optimistically records a tiny check-in (`:tiny`) and syncs it through the op log, while tapping the main check button upgrades a tiny check-in to a full check-in
