## ADDED Requirements

### Requirement: Text size on the native screens
In the iPhone and Android apps, the text size this device picked in Settings → Appearance SHALL also scale the native screens (lists, list header, sidebar and quick add) like the web pages, over the phone's own text size, and Default SHALL leave them on the phone's own size. The app SHALL keep the last size, so the next start draws it from the first frame. It SHALL work offline and write no op.

#### Scenario: The native screens follow the app's text size
- **WHEN** native screens are on in the iPhone or Android app and the person picks Largest
- **THEN** the native list, its header and quick add grow with the web pages, without a restart

#### Scenario: Default follows the phone again
- **WHEN** the person picks Default
- **THEN** the native screens use the phone's Dynamic Type size or font scale again

#### Scenario: An older app
- **WHEN** the app on the phone predates this change
- **THEN** its native screens keep the phone's own size and nothing else changes
