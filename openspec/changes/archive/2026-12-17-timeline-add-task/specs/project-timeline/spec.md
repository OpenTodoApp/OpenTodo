## ADDED Requirements

### Requirement: Add a task from a section heading
On a project's timeline, each section's heading, and the "No section" heading, SHALL offer the list's "+" ("Add a task to {section}") to a user who may add tasks to the project, and SHALL NOT offer it to a viewer. From 768 px it SHALL open the same quick add as the list's section add, under the heading and pre-set to that section; below 768 px it SHALL open the shared add sheet with that section, as the list does. A task added there SHALL be created in that section exactly as from the list's section add, offline first and through the same ops, with any date, deadline or reminder read from the quick add's text as anywhere else, and SHALL appear on the timeline at once: as a bar when it has dates, under Unscheduled when it has none. Enter SHALL keep the quick add open for the next task and Escape SHALL close it. While it is open, the dependency arrows SHALL be hidden.

#### Scenario: Add to a section while planning
- **WHEN** the user clicks "+" on the "Flights" heading of the "Trip" timeline, types "Check in tomorrow" and presses Enter
- **THEN** "Check in" is created in "Flights" with tomorrow's date and its bar appears on the timeline

#### Scenario: On a phone
- **WHEN** the user taps "+" on the "Doing" heading of the timeline on a 390 px screen
- **THEN** the add sheet opens naming "Doing", and a task added there is in that section

#### Scenario: Viewer
- **WHEN** a viewer opens a shared project's timeline
- **THEN** its section headings show no "+"
