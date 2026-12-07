## ADDED Requirements

### Requirement: Latest occurrence without catch-up
The recurrence calculators SHALL give, for a calendar rule, the last occurrence strictly after a due date and on or before a given date, bounded by `until`, or none; interval rules SHALL count from the due date so month ends do not drift, and rules repeating after completion SHALL have none. The Go and TypeScript calculators SHALL agree on shared vectors.

#### Scenario: Missed days
- **WHEN** a daily rule's due date is December 1 and the date asked is December 4
- **THEN** the latest occurrence is December 4

#### Scenario: Month end
- **WHEN** a monthly rule's due date is January 31 and the date asked is March 30
- **THEN** the latest occurrence is February 28
