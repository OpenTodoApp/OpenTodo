## MODIFIED Requirements

### Requirement: Add task from outside the app opens the native sheet

On Android with native screens on, Add task from the launcher shortcut, the quick settings tile or a widget's "+" SHALL open the native quick add sheet, as the + does, also when the app was not running; where the web app has no native sheet for the screen, its own sheet SHALL open. With native screens off the web app's sheet SHALL open as before.

#### Scenario: The shortcut from a closed app

- **WHEN** native screens are on, the app is closed, and someone picks Add task from the app icon's shortcuts
- **THEN** the app opens with the native quick add sheet and its title field focused

#### Scenario: A widget's "+" from a closed app

- **WHEN** native screens are on, the app is closed, and someone taps "+" on a widget
- **THEN** the app opens with the native quick add sheet, not the web composer over the Inbox
