## ADDED Requirements

### Requirement: Configurable task swipe actions
The web app SHALL store swipe settings on this device and let users configure 0 to 3 left-swipe actions and 0 to 3 right-swipe actions on task rows (`Complete`, `Schedule`, `Today`, `Tomorrow`, `Next week`, `Edit title`, `Priority`, `Move to project`, `Labels`, `Duplicate`, `Delete`).

#### Scenario: Configuring single or multiple actions per swipe side
- **WHEN** the user opens Swipe actions from in-app Settings and picks actions for Swipe right and Swipe left
- **THEN** swiping a task row in the configured direction displays the chosen action(s) immediately without restarting the app
- **AND** when multiple actions are configured on a side, a short swipe reveals a tappable action tray while a full swipe executes an available non-destructive primary action

#### Scenario: Disabling one swipe side
- **WHEN** the user clears all actions for a swipe direction
- **THEN** swiping a task row in that direction performs no action

### Requirement: Cancel interrupted row swipes

When the platform cancels a row swipe at any distance, the app SHALL restore the row without dispatching its action.

#### Scenario: The platform cancels a swipe after the commit threshold

- **WHEN** the pointer is cancelled
- **THEN** the row returns to its original position and the task is unchanged

### Requirement: Honor device swipe actions on native list routes

With Native screens enabled, Android and iOS SHALL keep the native list when swipe preferences change. The web engine SHALL supply the available actions in the configured order with their labels and task intents. Empty directions SHALL do nothing. Existing edit permissions, scheduling rules and Undo SHALL apply. Preferences stay on the device. Offline writes use the usual operations and converge on sync.

#### Scenario: Choosing multiple actions or disabling one side

- **WHEN** a person chooses several actions on one side and disables the other
- **THEN** a short swipe on the enabled side reveals the choices and a full swipe invokes only an available non-destructive first action
- **AND** the other side performs no action, including after relaunch

#### Scenario: Unavailable action or interrupted gesture

- **WHEN** the original first choice is unavailable or the system cancels a gesture
- **THEN** releasing cannot run a secondary action
- **AND** read-only rows expose no writes and locked lists expose no rows

#### Scenario: Changing the setting and using older apps

- **WHEN** a person changes a choice while a native list is subscribed
- **THEN** the new row actions take effect without changing routes or replacing the native list
- **AND** a row without custom choices keeps the original completion and scheduling gestures, including with an older bridge

#### Scenario: Picker and hold menu

- **WHEN** a swipe requests a picker or title edit
- **THEN** an editable control appears above the native list for that task and closing it returns to the list
- **AND** the checkbox, hold menu, keyboard and reorder remain independent of swipe choices

#### Scenario: Restoring the default gestures

- **WHEN** a person restores both directions to their defaults
- **THEN** the same native list uses Complete or Reopen and Schedule as before

#### Scenario: Delete needs a tap

- **WHEN** Delete is first or alone on either side
- **THEN** a short or full swipe reveals the choices without deleting the task
- **AND** only tapping Delete moves the task to Trash and offers Undo

#### Scenario: Bounded swipe choices

- **WHEN** a version 5 shell receives a custom swipe action
- **THEN** the action has a 1 to 60 character id, a 1 to 40 character intent name and a label of at most 200 characters

#### Scenario: Edit from a native row

- **WHEN** a person chooses Edit on a native swipe and the web view has no keyboard focus
- **THEN** the native list steps aside for the title field and its Save and Cancel controls without waiting for a focus event
- **AND** closing the editor restores the native list
