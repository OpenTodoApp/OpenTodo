## ADDED Requirements

### Requirement: A weekday of the month every N months
The rule grammar SHALL also read `every N months on [the] <ordinal> weekday` and `every N months on [the] <ordinal> <weekday name>` (ordinals `1st` to `4th` or `last`, as words or with a suffix), stored as `every N months on the last weekday` or `every N months on the 2nd tuesday`; with N = 1, or as `every month on …`, it SHALL be stored as the monthly rule (`every last weekday`). The rule SHALL repeat on that day in every Nth month counted from the month of the current due date, also when catching up; a task without a due date SHALL get the nearest matching day. It SHALL be a calendar pattern, never completion-relative, and SHALL take `until` and `for N times`. CalDAV SHALL serve it as `FREQ=MONTHLY;INTERVAL=N` with its `BYDAY` (and `BYSETPOS` for the weekday of the month) and read that RRULE back as the rule. The rule is the existing string field, so it works offline and converges like any rule; a 1.0 device shows it as text.

#### Scenario: Every 6 months on the last weekday
- **WHEN** a task due Thursday 31 December 2026 has `every 6 months on the last weekday` and is completed on time
- **THEN** it is next due Wednesday 30 June 2027, then Friday 31 December 2027

#### Scenario: Due date before the rule's day
- **WHEN** the rule is set on a task due 13 December 2026 and the task is completed that day
- **THEN** it is next due 31 December 2026

#### Scenario: Catching up keeps the months
- **WHEN** a task with `every 6 months on the last weekday` due 30 June 2026 is completed on 10 February 2027
- **THEN** it is next due 30 June 2027

#### Scenario: Monthly spelled with an interval
- **WHEN** the user enters `every month on the last weekday` or `every 1 month on the 2nd tuesday`
- **THEN** the stored rule is `every last weekday` or `every 2nd tuesday`

#### Scenario: Read in the interface language
- **WHEN** the rule `every 6 months on the last weekday` is shown in German
- **THEN** it reads "Alle 6 Monate am letzten Werktag"

#### Scenario: Not after completion
- **WHEN** the user enters `every 6 months on the last weekday after completion`
- **THEN** the rule is refused as invalid and nothing is stored
