# project-notes Specification Delta

## ADDED Requirements

### Requirement: The project's notes in the native list
The native project list SHALL show, after the project's tasks, the same notes as the web page's Notes group, at most 5, each with its title and when it changed, opening the note; with more, one more item SHALL open Notes narrowed to the project. Apps SHALL draw them without a new version. They SHALL come from the device's own data, offline included.

#### Scenario: A note on the phone
- **WHEN** a person with native screens opens "Birthday dinner", which has one note
- **THEN** the note shows after the tasks and a tap opens it

#### Scenario: Many notes
- **WHEN** the project has 7 notes
- **THEN** 5 show and "Show all (7)" opens Notes narrowed to the project
