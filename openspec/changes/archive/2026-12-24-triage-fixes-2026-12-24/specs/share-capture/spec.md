## ADDED Requirements

### Requirement: The capture screen on Android with Native screens
On Android with Native screens on, the capture screen a share opens (`/share`) SHALL be shown as the page itself: the native frame, its tab bar and the native list a launch drew SHALL step aside while it shows, so it takes touches at once, and SHALL come back when the app shows its own screens again.

#### Scenario: Share a link from Chrome
- **WHEN** Native screens are on and the person shares a page from Chrome to OpenTodo while the app is closed
- **THEN** the capture screen opens with the link, takes touches, and saving it adds the task
