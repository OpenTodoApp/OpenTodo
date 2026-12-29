## ADDED Requirements

### Requirement: Now at the end of a line
The parser SHALL read a now word (English `now` or `right now`, or its bundled equivalent in each active language) as the current minute on the current calendar day when it is the last word of the title: after it the line SHALL hold only other recognised attributes (a project, labels, a priority, an estimate, a link, an assignee) or nothing. A now word followed by a title word, quoted text or a phrase left as text SHALL stay in the title. The due date SHALL be the calendar day of now, which is the logical today, or the day after it while the wall clock is before the day start; "A time already past today means tomorrow" SHALL NOT move it, and a dialog for one day SHALL NOT move it to that day. A line that also names a date, a time or a recurrence SHALL keep the now word as text. Without a reference time (a caller that passes none) the word SHALL stay in the title. Parsing stays pure and offline: now comes from the device, and the result is the usual floating `{date, time}` due, written and converged like any created task.

#### Scenario: Now at the end
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Call Anna now`
- **THEN** the title is `Call Anna` and the task is due `{date: "2026-10-09", time: "16:05"}`, shown in Today

#### Scenario: Typed in the Inbox
- **WHEN** the user enters `Call Anna now` in the Inbox at 16:05 on 2026-10-09
- **THEN** the task stays in the Inbox and is due today at 16:05, so Today lists it too

#### Scenario: Attributes after it
- **WHEN** it is 16:05 on 2026-10-09 and the user enters `Call Anna now #Work p1`
- **THEN** the title is `Call Anna`, in project Work with priority 1, due `{date: "2026-10-09", time: "16:05"}`

#### Scenario: Not at the end
- **WHEN** the user enters `Now playing` or `Call now about the bill`
- **THEN** the title keeps every word and the task has no due date

#### Scenario: With another date or time
- **WHEN** the user enters `Call Anna tomorrow now` or `Call Anna at 5pm now`
- **THEN** the task is due tomorrow, or at 17:00, and `now` stays in the title

#### Scenario: Before the day start
- **WHEN** the day start is 04:00 and it is 01:00 on Saturday 2026-10-10, so the logical today is Friday 2026-10-09, and the user enters `Take pills now`
- **THEN** the task is due `{date: "2026-10-10", time: "01:00"}`

#### Scenario: Another language
- **WHEN** it is 16:05 on 2026-10-09, Italian is active and the user enters `Chiamare Anna adesso`
- **THEN** the title is `Chiamare Anna` and the task is due `{date: "2026-10-09", time: "16:05"}`
