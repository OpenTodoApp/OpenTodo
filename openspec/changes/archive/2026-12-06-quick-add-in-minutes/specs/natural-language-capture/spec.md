## ADDED Requirements

### Requirement: Relative times in hours and minutes
The parser SHALL read `in N hours` and `in N minutes`, with the hour and minute words of every bundled language and a one-word count (`in an hour`, `in a minute`), as the clock time N hours or N minutes after now, at minute precision. When that time falls after midnight the due date SHALL be the following day, or later for a large N. The phrase fixes its own date, so "A time already past today means tomorrow" SHALL NOT move it. Parsing stays pure and offline: now comes from the device, and the result is the usual floating `{date, time}` due, written and converged like any created task.

#### Scenario: Minutes from now
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Call in 5 minutes`
- **THEN** the title is `Call` and the task is due `{date: "2026-10-09", time: "16:10"}`

#### Scenario: Minutes past the hour
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Call in 90 min`
- **THEN** the task is due `{date: "2026-10-09", time: "17:35"}`

#### Scenario: Minutes past midnight
- **WHEN** it is 23:50 on 2026-10-09 and the user enters `Leave in 30 minutes`
- **THEN** the task is due `{date: "2026-10-10", time: "00:20"}`

#### Scenario: Hours past midnight keep the minutes
- **WHEN** it is 22:45 on 2026-10-09 and the user enters `Call in 3 hours`
- **THEN** the task is due `{date: "2026-10-10", time: "01:45"}`

#### Scenario: Another language
- **WHEN** it is 16:05 on 2026-10-09, German is active, and the user enters `Tee in 10 Minuten`
- **THEN** the title is `Tee` and the task is due `{date: "2026-10-09", time: "16:15"}`
