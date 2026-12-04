# Spec Delta

## ADDED Requirements

### Requirement: Widget rows like the app's
The Android app's Today, Upcoming and Inbox widgets and the iOS app's Today and Inbox widgets SHALL draw each task as the app's compact row does: a circle in the colour of the task's priority as the app draws it (P1 to P3 in the app's priority colours, P1 and P2 filled, P4 neutral), the title on one line, and the task's details in a muted line (on iPhone at the end of the row's line): the time where the widget shows it, the task's deadline in the words the app's rows use (a countdown such as "3d", Today or "2d over" from the app's day, or the date when the account shows deadlines as dates), in the overdue colour once the deadline has come, has passed or falls before the task's date and muted otherwise (two tones, simpler than the app's), and the number of its subtasks completed of all. On Android the project and an overdue task's date SHALL stay on that line. The details SHALL be published by the web app with the rows, only while the account is readable, and read from the last publication only, so they follow the app's data offline and converge with it once it syncs; the widget SHALL make no request of its own. The deadline's countdown SHALL follow the app's day at the start of the next day without waiting for a publication. Each row's accessible name SHALL say its priority, whether it is overdue and its deadline in words, not by colour alone, and the circle and the details SHALL keep their contrast in light and dark. Android rows SHALL be at most 40 dp high with a one-line title, the whole row opening the task and the circle completing it. A shell that does not read the details SHALL draw the rows as before, and a publication without them SHALL draw rows without details.

#### Scenario: A task like in the app
- **WHEN** the Today list holds the P1 task "Send the invoice" with a deadline in 3 days and 1 of its 3 subtasks completed
- **THEN** the Today widget draws it with a filled circle in the P1 colour, the title, "3d" and "1/3", and a screen reader reads "Send the invoice, Priority 1, Deadline", the date, "3d, 1 of 3 subtasks completed"

#### Scenario: A deadline that has passed
- **WHEN** a task's deadline was two days ago
- **THEN** its row shows "2d over" in the overdue colour

#### Scenario: The next day without opening the app
- **WHEN** the app's day starts and the app has not published since the evening before
- **THEN** a deadline that read "1d" reads Today

#### Scenario: Deadlines as dates
- **WHEN** the account shows deadlines as dates
- **THEN** the rows show the deadline's date in the countdown's place, and the accessible name still says the countdown

#### Scenario: More tasks fit
- **WHEN** a 4x2 Today widget on Android lists one-line tasks
- **THEN** each row is at most 40 dp high, so the widget shows more rows than with 48 dp rows

#### Scenario: Locked encrypted account
- **WHEN** the device is locked
- **THEN** no deadline or subtask count is published, and the widgets show counts only

#### Scenario: An older web app
- **WHEN** the publication carries no details
- **THEN** each row shows its priority circle, title and the details it had before, without a deadline or subtasks
