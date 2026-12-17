## ADDED Requirements

### Requirement: Time ranges
A quick-add line SHALL read a dashed time range, `H[:MM][am|pm]` then a hyphen or an en dash then `H[:MM][am|pm]`, with or without spaces around the dash or before `am`/`pm` (`15:00-16:30`, `15-16`, `3-4pm`, `3pm-4:30pm`, `9:30–11`, `6:25 pm - 9 PM`), the same in every language. The start SHALL set the due time as a single time does, and the length SHALL set the estimate, unless the line also has an estimate token, which SHALL win. `am`/`pm` on one end SHALL apply to the other end when it has none and that keeps the start before the end. A range whose end is not after its start (past midnight) SHALL NOT be a range and SHALL stay in the title. Two bare hours SHALL be a range only after an "at" word or when the end hour is 13 or later; a dashed pair that the line's date order reads as a date SHALL stay a date. The due chip and the estimate chip SHALL cover the range's words, and dismissing either SHALL keep the whole range as text. Parsing stays pure and offline, and the task is written as one create op like any quick-add line.

#### Scenario: A range with spaces and pm words
- **WHEN** today is 2026-10-09 at 10:00 and the user enters `Exam 6:25 pm - 9 PM`
- **THEN** the title is `Exam`, the task is due `{date: "2026-10-09", time: "18:25"}` and its estimate is 155 minutes

#### Scenario: pm on the end
- **WHEN** today is 2026-10-09 at 10:00 and the user enters `Call 3-4pm`, then `Meet 11-1pm`
- **THEN** the first is due at 15:00 with a 60-minute estimate, and the second at 11:00 with a 120-minute estimate

#### Scenario: An estimate token wins
- **WHEN** the user enters `Call 15:00 - 16:00 +2h`
- **THEN** the task is due at 15:00 with a 120-minute estimate

#### Scenario: Not a range
- **WHEN** the user enters `Shift 22:00-02:00`, then `Buy 3-4 tomatoes`
- **THEN** both titles are the lines as typed, with no due date and no estimate
