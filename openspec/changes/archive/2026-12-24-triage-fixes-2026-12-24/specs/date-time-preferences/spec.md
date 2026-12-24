## ADDED Requirements

### Requirement: Date group headings name another year
A date group heading (Upcoming's days, a list grouped by date, the display) for a date outside the logical today's year SHALL name its year in the date format the person chose, as compact dates do; a heading in the current year SHALL not.

#### Scenario: Next year in Upcoming
- **WHEN** today is 24 December 2026 and Upcoming lists a task due Wednesday 3 February 2027 with the day-month format
- **THEN** its heading reads "Wednesday 3 Feb 2027"
