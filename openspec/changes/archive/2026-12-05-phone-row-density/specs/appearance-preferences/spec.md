## MODIFIED Requirements

### Requirement: Density preference
Each user SHALL have a density preference, `comfortable` (default) or `compact`, stored and synced like mode and theme as an additive preference, applied at once to task rows, group headers and the sidebar. Comfortable rows SHALL be 36 px and compact rows 32 px with a fine pointer. Below 768 px a phone list's task row with a one-line title and no line of facts SHALL be 48 px in Comfortable and 44 px in Compact, and grow by its title's second line and its line of facts only; its check, tick box, fold and end cell SHALL be as tall as that row. A client SHALL treat an unknown value as `comfortable` and keep the stored value unchanged. Touch targets SHALL stay 44 px on coarse pointers in both densities. This is presentation only: the preference is written offline like any other and converges by last-writer-wins.

#### Scenario: Compact on two devices
- **WHEN** the user picks Compact on a laptop
- **THEN** rows are 32 px tall there at once and on the user's tablet after sync, where touch targets remain 44 px

#### Scenario: A project on a phone
- **WHEN** a project with the tasks "Task 1", "Task 2" and "Task 3" is open on a 390 px phone in Comfortable
- **THEN** each row is 48 px tall and its check is a 48 px tall target

#### Scenario: Compact on a phone
- **WHEN** the user picks Compact and opens the Inbox on a 390 px phone
- **THEN** a row with a one-line title is 44 px tall, as in 1.0, and its check and its open control are each at least 44 px tall
