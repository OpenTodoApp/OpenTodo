## ADDED Requirements

### Requirement: Task count on Stream entries
A Stream entry SHALL show, in its meta line, how many open tasks were made from the note ("1 task", "2 tasks"), and nothing when there are none. Done and deleted tasks SHALL not be counted.

#### Scenario: Count
- **WHEN** two tasks were made from a note and one of them is done
- **THEN** the note's Stream entry reads "1 task" in its meta line

#### Scenario: All done
- **WHEN** every task made from a note is done
- **THEN** the entry shows no task count
