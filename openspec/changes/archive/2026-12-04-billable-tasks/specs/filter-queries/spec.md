## ADDED Requirements

### Requirement: Billable term
`billable` SHALL match tasks that are billable, by their own flag or their project's (OpenSpec `billable-tasks`), with the same open-only default as every other term; `!billable` SHALL match the others. It SHALL be a keyword in the published grammar and a reserved word, accepted by the server's validation of saved views and evaluated on the device from local data, offline included, whether or not the Billing switch is on.

#### Scenario: Invoicing list
- **WHEN** the user enters `billable & completed = this month`
- **THEN** the tasks completed this month that are billable, by flag or by project, are listed

#### Scenario: Saved and offline
- **WHEN** the user saves `billable & #Client A` as a view and opens it on an offline device
- **THEN** the server accepts the view and the device lists the open billable tasks of "Client A" from local data
