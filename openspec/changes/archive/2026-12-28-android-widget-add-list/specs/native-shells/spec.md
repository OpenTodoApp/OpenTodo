## ADDED Requirements

### Requirement: A widget's "+" adds to its own list

On Android, the "+" of the Today, Upcoming, Inbox and Project widgets SHALL open quick add on that widget's list, as the iPhone's List widget does: due today from Today, the list's default from Upcoming and Inbox, in the chosen project from a Project widget. With native screens on the native sheet SHALL open on that list; with them off the web app's sheet SHALL. A Project widget showing a saved view and the Quick add widget SHALL open quick add as before.

#### Scenario: Today widget
- **WHEN** someone taps "+" on the Today widget
- **THEN** quick add opens with today as the date

#### Scenario: Project widget
- **WHEN** someone taps "+" on a Project widget showing Home
- **THEN** quick add opens with Home as the project

#### Scenario: Quick add widget
- **WHEN** someone taps the Quick add widget
- **THEN** quick add opens on the screen on top, as before
