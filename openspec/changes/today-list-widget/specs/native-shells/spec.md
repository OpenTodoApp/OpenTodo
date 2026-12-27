## ADDED Requirements

### Requirement: Today list widget on the iPhone
The iOS app SHALL offer a **Today list** home-screen widget beside the Today widget, in the small, medium and large sizes, listing the tasks the Today widget lists (today's and overdue open tasks from the last publication), under a header with "Today" and the number of open tasks. Each row SHALL be drawn as the other list widgets' rows (widget rows like the app's), with the title only in the small size, and on iOS 17 and later, when the publication says the web app can complete tasks, SHALL have a completion circle that completes the task as the Today widget's circle does: hidden at once, completed by the web app through its own operations the next time the app runs, and shown again if no publication confirms it within 30 minutes. When more tasks are open than the widget has room for, its last line SHALL say how many more there are. A tap on a task SHALL open it in the app, and a tap anywhere else SHALL open Today. While an encrypted account is locked, the widget SHALL show the count without titles or circles; before the app has published, it SHALL ask the person to open the app. It SHALL read only the publication the Today widget reads and SHALL never make a request of its own. The Today widget SHALL stay as it is.

#### Scenario: Tick off the day from a small widget
- **WHEN** Today holds "Call the plumber" and "Water the plants" and the person has a small Today list widget on iOS 17
- **THEN** the widget lists both with a circle, and a tap on the circle of "Water the plants" hides it and drops the count to 1 at once

#### Scenario: More than fit
- **WHEN** nine tasks are open for today and the widget is medium
- **THEN** it lists the first four and its last line says "+5 more"

#### Scenario: Open Today
- **WHEN** the person taps the widget outside a task
- **THEN** the app opens on Today

#### Scenario: Locked encrypted account
- **WHEN** the account is locked
- **THEN** the widget shows the count of today's tasks without titles or circles
