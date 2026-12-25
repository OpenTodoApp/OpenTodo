## ADDED Requirements

### Requirement: A reusable list's add in the native frames

On a reusable list the web app SHALL tell a native frame that its add button is not a plain task add, so the + opens the web app's sheet, which suggests the list's ticked items.

#### Scenario: Adding milk again on Android

- **WHEN** native screens are on and someone taps + on a reusable list with "Milk" ticked and types "mil"
- **THEN** the sheet suggests "Milk"
