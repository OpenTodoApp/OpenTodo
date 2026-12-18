## 1. CalDAV

- [x] 1.1 Encode: a deadline that would put DUE before DTSTART is served as DTSTART = DUE = the due date; `TestDeadlineBeforeDueEncode`
- [x] 1.2 Inbound: the served DTSTART is not kept as client data, the deadline and reminders survive a round trip and a move; `TestCaldavDeadlineBeforeDue`
- [x] 1.3 docs/caldav.md names the case
