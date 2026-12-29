## MODIFIED Requirements

### Requirement: A quieter Today and Upcoming on a phone
On a phone Today SHALL show the Up next card only while it lists two open tasks or more. When Today's briefing says the day is done or clear, Today SHALL NOT also show its empty state. While habits are still to keep, Today SHALL NOT say nothing is due today. Upcoming's briefing SHALL show its lead and what stands out. It SHALL NOT add that every day still has room, nor what tomorrow starts with, which the week strip and the first day's group show.

#### Scenario: One task left today
- **WHEN** Today lists one open task and Today opens on a phone
- **THEN** no Up next card shows, and the Done today card and the task's row do

#### Scenario: The day is done
- **WHEN** the last task of today is completed on a phone
- **THEN** the briefing says the day is done and what tomorrow starts with, and no "Nothing due today" shows under it

#### Scenario: Only habits are due
- **WHEN** Today lists no open task and two habits are still to keep
- **THEN** the Habits card shows and no "Nothing due today" shows

#### Scenario: Upcoming with nothing standing out
- **WHEN** 20 tasks fall in the next seven days, no day is full, and Upcoming opens on a phone
- **THEN** the briefing reads "20 tasks in the next seven days." and nothing more
