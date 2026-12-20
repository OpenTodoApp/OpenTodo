## ADDED Requirements

### Requirement: Start phrases
The parser SHALL recognise a start word (English `start` or `starts`, or its bundled equivalent in each active language) directly before a date phrase, and SHALL set the task's start to that date instead of its due date; a time directly after the date SHALL set the task's start time. A start word directly before a time alone SHALL set the start to today at that time. The start SHALL get its own chip, and dismissing it SHALL keep the words as text. A start word with no date or time after it SHALL stay in the title. A dated start SHALL keep the line from being parked in Someday. The words that give a repeating rule its first date (`every monday starting november 2`) SHALL keep that meaning. Only the first start phrase in a line SHALL count. A line that sets a start and no due date SHALL take no due date from the view it is typed in. The task's start is written through the op log like any other field, so it works offline and converges by the per-field rule. The web parser and the CLI's parser SHALL give the same result for every shared vector.

#### Scenario: Start date and time
- **WHEN** today is Wednesday 2026-10-14 and the user enters `Write report start friday 9am`
- **THEN** the task is titled `Write report`, has no due date, starts `2026-10-16` at 09:00, and a start chip is shown

#### Scenario: Time alone
- **WHEN** the user enters `Write report start at 9am` on 2026-10-14
- **THEN** the task starts `2026-10-14` at 09:00 with no due date

#### Scenario: With a due date and a deadline
- **WHEN** the user enters `Essay start monday due friday deadline 20 october` on 2026-10-14
- **THEN** the task starts `2026-10-19`, is due `2026-10-16` and has the deadline `2026-10-20`

#### Scenario: A start word without a date
- **WHEN** the user enters `Start the essay tomorrow`
- **THEN** the task is titled `Start the essay`, due tomorrow, with no start

#### Scenario: Dismissed chip
- **WHEN** the user dismisses the start chip of `Write report start friday`
- **THEN** the title is `Write report start friday` and the task has no start and no due date

#### Scenario: Other languages
- **WHEN** German is active and the user enters `Bericht Beginn Freitag 9 Uhr` on 2026-10-14
- **THEN** the task is titled `Bericht` and starts `2026-10-16` at 09:00

#### Scenario: Rules are unchanged
- **WHEN** the user enters `Water plants every monday starting november 2`
- **THEN** the rule is `every monday`, the first date is `2026-11-02` and the task has no start

#### Scenario: Typed in Today
- **WHEN** the user enters `Essay start monday` in Today
- **THEN** the task starts Monday and has no due date
