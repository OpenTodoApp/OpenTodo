# Spec Delta

## MODIFIED Requirements

### Requirement: Reminder phrases
The parser SHALL recognise reminder phrases introduced by a reminder word (`remind me`, `erinnere mich`, `rappelle-moi`, `ricordamelo`, `recuérdame`, `lembre-me` and documented variants) followed by a due-time phrase (`at due time`, `zur fälligkeit` and documented variants), an offset (`30 min before`, `1 hour after`, `2 days before`) or a moment (a time phrase, optionally with a date phrase). A due-time phrase SHALL become one relative reminder with offset 0, the reminder that fires at the task's due time. A line MAY carry several reminder phrases; each SHALL become one reminder and one chip. A reminder word with none of these bodies SHALL stay in the title, and a due-time phrase without a reminder word SHALL stay in the title too.

#### Scenario: Offset before the due time
- **WHEN** the user enters `Dentist tomorrow at 15:00 remind me 30 min before`
- **THEN** the title is `Dentist`, the task is due tomorrow at `15:00`, and one relative reminder with offset −30 minutes is created

#### Scenario: Two reminders
- **WHEN** the user enters `Flight 3 Nov at 06:00 remind me 1 day before remind me 2 hours before`
- **THEN** two relative reminders are created, with offsets −1440 and −120 minutes, and two chips are shown

#### Scenario: Reminder word alone stays literal
- **WHEN** the user enters `Email Sarah to remind me`
- **THEN** no reminder is created and the title is `Email Sarah to remind me`

#### Scenario: German reminder
- **WHEN** the browser language is `de` and the user enters `Zahnarzt morgen um 15 Uhr erinnere mich 30 Minuten vorher`
- **THEN** the task is due tomorrow at `15:00` with a relative reminder of −30 minutes

#### Scenario: At due time
- **WHEN** the user enters `Call mom today at 19:00 remind me at due time`
- **THEN** the title is `Call mom`, the task is due today at `19:00`, and one relative reminder with offset 0 is created, so it fires at `19:00` and follows the task when it is rescheduled

#### Scenario: At due time without a due date
- **WHEN** the user enters `Prepare slides remind me at due time` in the Inbox
- **THEN** a relative reminder with offset 0 is created with no firing time, the chip reads `at due time · needs a due date`, and the reminder fires at the due time once the task gets one

#### Scenario: Due-time phrase without a reminder word stays literal
- **WHEN** the user enters `Call mom at 19:00 at due time`
- **THEN** no reminder is created and the title is `Call mom at 19:00 at due time`
