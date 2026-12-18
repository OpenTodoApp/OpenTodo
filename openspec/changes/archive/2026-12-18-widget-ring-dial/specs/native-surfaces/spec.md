## ADDED Requirements

### Requirement: The watch complication as a dial
The Apple Watch complication SHALL draw today as the iPhone's Lock Screen dial does: circular (the 12-hour face with the tasks with a time as dots and the hands), rectangular (the minutes to the next task, its title and the line of the day), inline (the minutes and the title) and corner (the minutes). The times SHALL come from the phone with the rows the watch already receives; a phone that sends no times SHALL leave the dial with the hands only. The complication SHALL never sync or call the server, and while the phone's account is locked SHALL show today's count without any title.

#### Scenario: The next task on the wrist
- **WHEN** the next task "Send the invoice" is at 11:00 and it is 10:41
- **THEN** the rectangular complication shows "in 19 min", "Send the invoice" and the line of the day with the 11:00 dot filled

#### Scenario: Locked
- **WHEN** the phone's encrypted account is locked
- **THEN** the complication shows today's count and no title
