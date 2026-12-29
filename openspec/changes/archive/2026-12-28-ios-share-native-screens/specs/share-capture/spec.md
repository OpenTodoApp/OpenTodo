## ADDED Requirements

### Requirement: The capture screen on iPhone and iPad with Native screens
On iOS with Native screens on, the capture screen a share opens (`/share`) SHALL be shown as the page itself, as on Android: the native frame, its tab bar and the native list or picture a launch drew SHALL step aside while it shows, so it takes touches at once.

#### Scenario: Share a link from Safari with the app closed
- **WHEN** Native screens are on and the person shares a page from Safari to OpenTodo while the app is closed
- **THEN** the capture screen opens with the link, takes touches, and saving it adds the task

#### Scenario: Share a link with the app open on a list
- **WHEN** Native screens are on and the person shares a page to OpenTodo while the app is open on a native list
- **THEN** the capture screen replaces the list and takes touches
