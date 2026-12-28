# notes-page Specification Delta

## ADDED Requirements

### Requirement: From a project's notes to its tasks
When Notes is narrowed to exactly one project, the page SHALL show under the search field how many open tasks the project has, as a link that opens the project's page. It SHALL count from the device's own data and SHALL NOT be drawn when the project has no open tasks or more than one project narrows the list.

#### Scenario: Back to the tasks
- **WHEN** Notes is narrowed to "Birthday dinner", which has two open tasks
- **THEN** "2 open tasks" shows under the search field and opens the project's page

#### Scenario: Nothing to do
- **WHEN** the narrowing project has no open tasks
- **THEN** no link is shown
