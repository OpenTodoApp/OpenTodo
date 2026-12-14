## ADDED Requirements

### Requirement: Repeating reminders
A time reminder (relative, absolute or deadline) MAY repeat every 15 to 1,440 minutes. The interval SHALL be a field of the reminder, none unless set, written as a field-level operation applied locally first, so it can be set offline and converges by per-field last-writer-wins like every reminder field. Once the reminder's firing time has passed it SHALL fire again at that time plus each whole interval, until its task is completed or deleted, the reminder is deleted, or its interval is removed. The repeat firings SHALL be derived on each device and on the server from the firing time and the interval and SHALL never be written; a delivery or a dismissal at or after a repeat firing SHALL answer that firing only. A snooze SHALL make the interval count from the snoozed time. Setting or changing the interval SHALL NOT move the firing time or clear its delivered or dismissed state. An absolute reminder of a repeating task and location reminders SHALL NOT repeat. When a reminder also repeats on missed occurrence days, the later of the two firings SHALL apply. Away periods, archived or trashed projects and graduated habits SHALL hold a repeat firing as they hold any firing. The reminder editor in the task panel SHALL offer the interval as one Repeat choice, and a repeating reminder SHALL show a repeat mark naming its interval.

#### Scenario: Every hour until done
- **WHEN** "Call the bank" has a reminder at 09:00 that repeats every hour, and the task is still open at 11:30
- **THEN** the reminder has fired at 09:00, 10:00 and 11:00, and fires again at 12:00

#### Scenario: Completed
- **WHEN** the task is completed at 12:10 on any device
- **THEN** no further firing is pushed, shown in the app or scheduled on a phone once the completion has synced

#### Scenario: Dismissed once
- **WHEN** the person dismisses the 11:00 firing
- **THEN** the reminder does not fire again before 12:00, and fires at 12:00

#### Scenario: Set offline
- **WHEN** the device is offline and the person sets a reminder to repeat every 30 minutes
- **THEN** it repeats on that device at once, keeps its firing time, and the interval reaches the server and every device on the next sync

#### Scenario: Two devices disagree
- **WHEN** device A sets the interval to every hour and device B, both offline, later sets it to every 2 hours, and both sync
- **THEN** every device repeats the reminder every 2 hours

#### Scenario: Invalid interval
- **WHEN** a client submits a reminder whose interval is not a whole number from 15 to 1,440
- **THEN** the write is rejected as an invalid operation and nothing changes

#### Scenario: Absolute reminder on a repeating task
- **WHEN** a daily task has an absolute reminder with an interval
- **THEN** it fires once at its time and does not repeat
