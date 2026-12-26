## ADDED Requirements

### Requirement: Ukrainian natural-language capture
Quick add SHALL offer Ukrainian independently of the interface language, retain English as an active fallback, and parse Ukrainian dates, recurrence and reminders without network requests in both web and Go. Ukrainian number words SHALL be accepted in supported count positions while unrelated task-title words remain unchanged.

#### Scenario: Relative dates
- **WHEN** the active language includes Ukrainian, today is 2026-10-09, and the line is Зателефонувати через три дні or Зателефонувати за три дні
- **THEN** the title is Зателефонувати and the due date is 2026-10-12

#### Scenario: Recurrence
- **WHEN** the line is Зателефонувати кожні три дні with Ukrainian active
- **THEN** the stored recurrence is every 3 days

#### Scenario: Ordinary quantities
- **WHEN** the line is Купити три яблука
- **THEN** the complete title is preserved without a date

#### Scenario: Offline capture
- **WHEN** a Ukrainian task is saved offline
- **THEN** existing operations store and synchronize the resolved values without reparsing the line
