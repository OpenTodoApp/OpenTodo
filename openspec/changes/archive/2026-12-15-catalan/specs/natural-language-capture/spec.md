## ADDED Requirements

### Requirement: Catalan capture
The parser SHALL bundle Catalan. It SHALL activate Catalan when the interface language is Catalan, for a browser preference such as ca-ES, or for a device quick-add override containing ca, retain English, and offer the native name Català in quick-add settings. Parsing SHALL work offline and store resolved task values through the existing operation and convergence rules.

#### Scenario: Catalan date and time
- **WHEN** today is 2026-10-09, Catalan is active and the line is Trucar al dentista demà a les 15:30
- **THEN** the title is Trucar al dentista and the due date is 2026-10-10 at 15:30

#### Scenario: Elided month only next to a day
- **WHEN** Catalan is active and the line is Viatge 3 d’octubre a les 9
- **THEN** the title is Viatge and the task is due on the next 3 October at 09:00
- **AND** the line Pagar factures d’octubre keeps its whole text as the title with no due date

#### Scenario: Repeats and reminders
- **WHEN** Catalan is active and the line is Gimnàs cada dilluns i dijous, or Trucar demà recorda-m’ho 30 minuts abans
- **THEN** the first repeats every Monday and Thursday, and the second is due tomorrow with a reminder 30 minutes before

#### Scenario: Someday in Catalan
- **WHEN** Catalan is active and the line is Aprendre a navegar més endavant
- **THEN** the title is Aprendre a navegar and the task is parked in Someday

#### Scenario: Parity
- **WHEN** the shared Catalan vectors are parsed by TypeScript and Go with the same reference date and languages
- **THEN** both produce identical titles, dates, recurrence rules, reminders and deadlines
