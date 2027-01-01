## ADDED Requirements

### Requirement: Blockers open from the Blocked-by editor
The Blocked-by editor in the detail panel SHALL list, above its search, the tasks this one waits for, each a button named with its title that opens that task.

#### Scenario: Open a blocker
- **WHEN** a task waits for "Book the venue" and the user opens its Blocked-by editor and clicks "Book the venue"
- **THEN** the editor closes and "Book the venue" opens in the panel
