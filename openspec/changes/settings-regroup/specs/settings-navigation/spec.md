## MODIFIED Requirements

### Requirement: Settings groups
The section list SHALL show sections in this order and in these groups (alternative A of `Proposals/settings-regroup`, pending the maintainer's choice). You: Account, Appearance. How you work: Tasks, Features, Notifications, Capture. Together and connected: Workspaces, AI and integrations, Data. This server: Server administration, shown to the owner only and set apart at the end. About SHALL be reached from the list's footer line. Groups SHALL be labelled headings, a group with no visible section SHALL be omitted, and each group's list SHALL be exposed to assistive technology under its heading.

#### Scenario: Group headings for screen readers
- **WHEN** a screen reader user moves through the list
- **THEN** each group is announced by its heading before its section links, and This server is absent for a member

#### Scenario: Owner order
- **WHEN** the owner opens the list
- **THEN** the ten sections appear in the four groups in the stated order, Server administration last

#### Scenario: A feature's settings beside its switch
- **WHEN** the user looks for the Pomodoro work length
- **THEN** it is found under Features, on the Focus timer row's page, not in a General section
