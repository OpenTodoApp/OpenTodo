## ADDED Requirements

### Requirement: Dotted time after a date
A dotted time `H.MM` (hours 0 to 23, minutes 00 to 59) directly after a date phrase SHALL set the due time, as `H:MM` does, without an "at" word. Elsewhere a dotted number SHALL keep today's rule: it is a time only after an "at" word or with an hour word, and otherwise stays in the title. The TypeScript parser and the Go port SHALL agree on shared vectors.

#### Scenario: After a date
- **WHEN** it is 10:00 on 2026-10-09 and the user enters `Task XYZ today 17.00`
- **THEN** the title is `Task XYZ` and the task is due `{date: "2026-10-09", time: "17:00"}`

#### Scenario: After tomorrow
- **WHEN** the user enters `Call mum tomorrow 9.30` on 2026-10-09
- **THEN** the title is `Call mum` and the task is due `{date: "2026-10-10", time: "09:30"}`

#### Scenario: A dotted number elsewhere
- **WHEN** the user enters `Buy 2.50 milk` or `Read chapter 4.20 tomorrow`
- **THEN** `2.50` and `4.20` stay in the title, and the second task is due tomorrow without a time
