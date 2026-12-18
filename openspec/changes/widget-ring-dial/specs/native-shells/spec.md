## ADDED Requirements

### Requirement: The Today widget's ring
The iPhone's Today widget SHALL come in small, medium and large sizes, and the Android Today widget SHALL show the same ring. The ring SHALL show the tasks done today out of those done today and those still open today, from the counts the web app published. The small size SHALL show the ring with the number of open tasks and the next task under it; the medium size SHALL show the ring with done of all, the next task with its time and the minutes left to it, and a Done button; the large size SHALL show the ring with the share done, today's rows with their completion circles, and Add task, which opens quick add. The next task SHALL be the first open task of today with a time not yet past, or else the first open task. Done SHALL complete the next task exactly as the row's circle does, and SHALL not be drawn where the publication does not allow completing. On Android the Today widget's header SHALL show the ring with the open count inside and "n of m done" under the title, above its list. Without the done count from the web app, the widget SHALL show the open count without a ring. While the account is locked the widget SHALL show the counts and the ring only, without titles or Done. Offline, a Done tap is stored as an operation like any completion and converges through the op log.

#### Scenario: The medium widget
- **WHEN** one of seven tasks for today is done and "Send the invoice" is due at 11:00 while it is 10:41
- **THEN** the medium widget shows the ring at 1/7, "Send the invoice", "11:00", "in 19 min" and a Done button

#### Scenario: Done from the widget
- **WHEN** the person taps Done on the medium widget
- **THEN** the task disappears from the widget at once, the ring grows, and the web app completes it in a background run

#### Scenario: An older web app
- **WHEN** the publication has no done count
- **THEN** the widget shows the open count without a ring

#### Scenario: Locked
- **WHEN** the encrypted account is locked
- **THEN** the widget shows the ring and the counts, and no title and no Done

### Requirement: Lock Screen widgets on the iPhone
The iPhone app SHALL offer Lock Screen widgets that draw today as a dial: a circular one with a 12-hour face, a dot for each of today's open tasks with a time (larger and filled for the next one, filled and muted once ticked on the widget) and the hands at the current time; a rectangular one with the minutes to the next task, its title and a line of the day with the same dots and a mark at the current time; and an inline one with the minutes and the next task's title. The minutes SHALL keep counting between publications. They SHALL read only the web app's publication and make no request. While the account is locked they SHALL show today's count without any title.

#### Scenario: The dial on the Lock Screen
- **WHEN** today has open tasks at 09:30, 11:00 and 15:00 and it is 10:41
- **THEN** the circular widget shows three dots, the 11:00 one larger and filled, and the hands at 10:41

#### Scenario: No task with a time
- **WHEN** no open task of today has a time
- **THEN** the dial shows only the hands, and the rectangular widget names the first open task without minutes
