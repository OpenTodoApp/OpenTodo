## ADDED Requirements

### Requirement: Choose a pinned notification with the Android list picker

The Android pinned list picker SHALL use the native kit’s sheet on phones and dialog on wider windows. It SHALL show the available built-in lists, projects and saved views in their own groups, mark the current choice and offer Unpin notification when a list is pinned. Choosing a row SHALL apply immediately. Dismissing the picker SHALL leave the device preference unchanged.

#### Scenario: Change a pinned list offline

- **WHEN** a person opens the picker from the tile, notification or settings with no network
- **THEN** the phone shows the published choices in the app’s theme and selecting a row switches the pin on this device only

#### Scenario: Confirm a menu suggestion

- **WHEN** a list menu suggests a list
- **THEN** the sheet names the list and waits for an explicit pin or unpin action, and cancelling leaves the existing selection intact

#### Scenario: Unavailable list

- **WHEN** the current list disappears or the publication locks
- **THEN** the person can still unpin without selecting another list and the locked picker discloses no private names
