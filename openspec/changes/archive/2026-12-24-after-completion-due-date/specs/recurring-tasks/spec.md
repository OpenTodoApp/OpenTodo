## MODIFIED Requirements

### Requirement: Completion-relative rules
For a rule with `after completion`, the next occurrence SHALL be computed from the local calendar date on which the task was completed, not from the previous due date, and the due time SHALL be preserved. That date SHALL stand even when a record already holds it, so completing the task again on the same day SHALL give the same due date each time; the exception jump of "Exceptions come from the records" applies to calendar rules. Every device and the server SHALL compute the same date offline from the rule and the completion day, so concurrent completions converge.

#### Scenario: Every 3 days after completion
- **WHEN** a task with `every 3 days after completion` due Monday is completed on Wednesday
- **THEN** its due date becomes Saturday

#### Scenario: Completed early
- **WHEN** the same task is completed on the Sunday before its Monday due date
- **THEN** its due date becomes the following Wednesday

#### Scenario: Completed again the same day
- **WHEN** a task with `every 3 days after completion` due Monday is completed on Monday, and then completed again several times that same Monday
- **THEN** its due date is Thursday after every completion, never a later date
