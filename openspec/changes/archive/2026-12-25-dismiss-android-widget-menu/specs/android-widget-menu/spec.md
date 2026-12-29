## ADDED Requirements

### Requirement: Overflow menu dismisses in place

An Android list widget's menu SHALL disappear at its anchor without sliding or fading when the user chooses an action, taps outside or presses Back.

#### Scenario: Refresh from the home screen
- **WHEN** a user with a configured server chooses Refresh in a widget menu
- **THEN** the menu disappears in place and the refresh runs in the background without opening the app

#### Scenario: Dismiss without choosing an action
- **WHEN** the user taps outside the menu or presses Back
- **THEN** the menu disappears in place and leaves the user on the home screen

#### Scenario: Navigate from the menu
- **WHEN** the user chooses Widget settings or Open in OpenTodo
- **THEN** the menu disappears in place and the requested screen opens normally
