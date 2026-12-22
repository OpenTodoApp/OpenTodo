## ADDED Requirements

### Requirement: A widget's task returns to the widget's list
A tap on a task in a home-screen or lock-screen widget SHALL open the task's page over the list the widget shows: Today, Upcoming, the Inbox, or the project or saved view chosen for it. Back on that page SHALL return to that list. It works offline and changes no data.

#### Scenario: From the Today widget
- **WHEN** the person taps a task of the project "Home" in the Today widget and then Back
- **THEN** the app shows Today

#### Scenario: From a Project widget showing a saved view
- **WHEN** the person taps a task in a Project widget that shows the view "Calls" and then Back
- **THEN** the app shows the view "Calls"
