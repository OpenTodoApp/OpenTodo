## ADDED Requirements

### Requirement: The published agenda
To a shell whose contract version knows it, the web app SHALL publish with the widgets' lists an agenda of the logical today and the two days after it: the open tasks the Today widget lists and those due on the later days, and the calendar events Today's agenda would show (enabled subscriptions, without the events hidden from Today on this device), whether or not Today's "Show calendar events" is on. Each item SHALL carry its day, its start and end when it has a time, its title, and its project's or calendar's colour; an event SHALL carry no location, notes or attendees. The items SHALL be in the app's order for each day and at most 60, today's first. While an encrypted account is locked, or after sign-out, no item SHALL be published. Where the workspace has Calendar off, the agenda SHALL hold tasks only. The agenda SHALL be computed from the device's own rows and cached events, so it works offline and follows other devices once they sync; publishing it SHALL write no op. A background run SHALL ask for fresh events only while the device knows a subscribed calendar, and not while the cached copy is younger than 10 minutes. An older shell SHALL receive the publication without the agenda.

#### Scenario: A day with a meeting
- **WHEN** today has a task at 14:00 and an event "Lunch with Marta" at 13:00 from an enabled calendar
- **THEN** the published agenda holds both under today with their start and end, the event without its location

#### Scenario: Hidden from Today
- **WHEN** the user hid "Standup" from Today on this phone
- **THEN** the agenda published on this phone does not hold it

#### Scenario: Offline
- **WHEN** the phone is offline and the events were cached this morning
- **THEN** the agenda is published from the cached events and the tasks on the phone, with no request

#### Scenario: Locked account
- **WHEN** the encrypted account is locked
- **THEN** the publication holds no agenda item

#### Scenario: No calendar
- **WHEN** the device knows no subscribed calendar and a background run publishes
- **THEN** the agenda holds tasks only and no events are requested

### Requirement: Agenda widget on the iPhone
The iPhone app SHALL offer an Agenda widget in the medium and large sizes that shows the published agenda at the current moment. Its rows SHALL be, in this order and as many as fit: today's items with a time that are not over; today's other open tasks (overdue, their time passed, or without a time); and tomorrow's items with a time, each with its weekday. An event SHALL leave the widget when it ends, and the widget SHALL move to the next day at the start of the app's day, both without a new publication. The header SHALL name the day, count today's open tasks and name an all-day event when there is one. On iOS 17 and later each task SHALL have the Today widget's completion circle, with the same queue, occurrence and 30-minute rule, and a task ticked in either widget SHALL be hidden in both; an event SHALL have none. A completion SHALL be made by the web app through its own operations: stored on the device while offline, synced later, and converging like any other completion. A tap on a task SHALL open it over that day in the Calendar, so Back returns to the day; a tap on an event or the header SHALL open the day, or Today where the workspace has Calendar off. While the account is locked the widget SHALL show the count only. Each row's accessible name SHALL say its time, its title and whether it is a calendar event. The widget SHALL never make a request of its own.

#### Scenario: What is next
- **WHEN** it is 12:10 and today has a task left open from 10:00, an event at 13:00 and tasks at 14:00 and 16:30
- **THEN** the medium widget shows the event, then the 14:00 and the 16:30 task, and its header counts three tasks; the large one also shows the task from 10:00

#### Scenario: An event ends
- **WHEN** the 13:00 event ends at 14:00 and the app does not run
- **THEN** the widget no longer shows it, and the next row moves up

#### Scenario: Overnight
- **WHEN** the app last published yesterday evening
- **THEN** in the morning the widget names the new day and leads with its first item

#### Scenario: Tick a task
- **WHEN** the user taps the circle of "Call the plumber" in the Agenda widget
- **THEN** it leaves the Agenda and the Today widget at once, and the web app completes it the next time the app runs

#### Scenario: Back to the day
- **WHEN** the user taps "Plan the team offsite" in the widget and then Back in the app
- **THEN** the task opens, and Back shows that day in the Calendar

#### Scenario: Nothing planned
- **WHEN** today and tomorrow have no item
- **THEN** the widget says there is nothing left for today

#### Scenario: Locked account
- **WHEN** the encrypted account is locked
- **THEN** the widget shows the count of today's tasks, and no title, event or circle

#### Scenario: An older web app
- **WHEN** the publication has no agenda
- **THEN** the widget asks the user to open the app, as a widget without a publication does
