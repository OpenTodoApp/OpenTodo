# Delta: caldav-sync

## MODIFIED Requirements

### Requirement: Property mapping
Each task SHALL be one VTODO resource, by default `<task-id>.ics` with UID equal to the task id; a client-chosen resource name or a UID that is not a usable task id SHALL be kept. The mapping SHALL be: SUMMARY↔title, DESCRIPTION↔description, DUE and DTSTART↔due and deadline (see "Deadline mapping" and "Inbound date shapes"), ESTIMATED-DURATION↔estimate_minutes (see "Estimate mapping"), VALARM↔reminders (see "Alarms as reminders"), PRIORITY↔priority (1→1, 2→5, 3→9, 4→0; inbound 1–4→1, 5→2, 6–9→3, 0→4), STATUS/COMPLETED↔completed_at, CATEGORIES↔labels by name, RELATED-TO (parent)↔parent_id, CREATED↔created_at.

#### Scenario: Due date with time
- **WHEN** a task due `2026-10-11` at `09:30` and without a deadline is fetched
- **THEN** the VTODO carries `DUE:20261011T093000` with no time zone and no DTSTART, and a client in any time zone shows 09:30 on that date

#### Scenario: Priority round trip
- **WHEN** a client sets PRIORITY 5 on a task
- **THEN** the task has priority 2 in the app and is served back with PRIORITY 5

#### Scenario: Priority between the named values
- **WHEN** a client sets PRIORITY 4 on one task and PRIORITY 6 on another
- **THEN** the first has priority 1 in the app and the second priority 3, the high and low of RFC 5545

#### Scenario: Estimate and reminder in the mapping
- **WHEN** a task with a 45-minute estimate and a "30 minutes before" reminder is fetched
- **THEN** the VTODO carries `ESTIMATED-DURATION:PT45M` and one VALARM with `TRIGGER:-PT30M`, and neither appears a second time as preserved client data
