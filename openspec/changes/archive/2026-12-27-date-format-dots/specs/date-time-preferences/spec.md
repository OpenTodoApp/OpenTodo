## MODIFIED Requirements

### Requirement: Date and time preferences
Each user SHALL have four preferences:
- date format: `system`, `day-month`, `day-month-dots`, `month-day` or `iso`
- time format: `system`, `12h` or `24h`
- first day of the week: `system`, `mon`, `sun` or `sat`
- day start: a time of day `HH:MM` from `00:00` to `06:00`, after which a new day begins for that person

The first three SHALL default to `system`, which follows the locale of the interface language (OpenSpec `localization`; the browser locale while the language is `system`) and its week information where available, else Monday. The day start SHALL default to `00:00`, the calendar midnight, which keeps today's behaviour. `day-month-dots` SHALL be `day-month` with numeric dates written with dots (`14.10.2026`) in every interface language, so changing the language does not change it; quick add, date fields and note template placeholders read and write it as `day-month`, the placeholders with dots. A client SHALL treat an unknown or missing value as `system`, and a missing, malformed or out-of-range day start as `00:00`, in every case keeping the stored value unchanged.

#### Scenario: New account
- **WHEN** a user who never opened the preferences views a task due on 2026-10-14 at 15:00
- **THEN** it is shown exactly as the browser locale formats it, as before this change

#### Scenario: Unknown value from a newer client
- **WHEN** a device receives a date format value it does not know
- **THEN** it formats dates as `system` and keeps the stored value unchanged

#### Scenario: System follows the chosen language
- **WHEN** the browser locale is `en-US`, the interface language is German and the three preferences are `system`
- **THEN** a task due on 2026-10-14 at 15:00 is shown as `14.10.2026`, `15:00`, and weeks start on Monday

#### Scenario: Browser region is kept
- **WHEN** the browser prefers `de-CH` and the interface language is German
- **THEN** `system` formats follow `de-CH`

#### Scenario: Day start out of range
- **WHEN** a device receives a day start of `09:00`, `4am` or an empty string
- **THEN** it behaves as if the day started at `00:00` and keeps the stored value unchanged

#### Scenario: Day start with minutes from a newer client
- **WHEN** a device receives a day start of `03:30`
- **THEN** it treats 03:29 as the previous day and 03:30 as the new day, even though its own Settings offer whole hours only

#### Scenario: Dots whatever the language
- **WHEN** the date format is `day-month-dots` and the interface language is English
- **THEN** a task due on 2026-10-14 is shown as `14.10.2026` where numeric dates are shown, and quick add reads `3.11` as 3 November
