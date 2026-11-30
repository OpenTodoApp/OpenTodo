## ADDED Requirements

### Requirement: A quieter Today and Upcoming on a phone
On a phone Today SHALL show the Up next card only while it lists two open tasks or more. When Today's briefing says the day is done or clear, Today SHALL NOT also show its empty state. Upcoming's briefing SHALL show its lead and what stands out. It SHALL NOT add that every day still has room, nor what tomorrow starts with, which the week strip and the first day's group show.

#### Scenario: One task left today
- **WHEN** Today lists one open task and Today opens on a phone
- **THEN** no Up next card shows, and the Done today card and the task's row do

#### Scenario: The day is done
- **WHEN** the last task of today is completed on a phone
- **THEN** the briefing says the day is done and what tomorrow starts with, and no "Nothing due today" shows under it

#### Scenario: Upcoming with nothing standing out
- **WHEN** 20 tasks fall in the next seven days, no day is full, and Upcoming opens on a phone
- **THEN** the briefing reads "20 tasks in the next seven days." and nothing more

### Requirement: Phone details that say a thing once
On a phone the date sheet and the quick add's date chips SHALL leave out a quick choice whose day is the same as the day of a choice before it. The subtasks head SHALL show the name and the count on one line, with no progress bar and no percentage. A project's line under its title SHALL name its members' count ("3 members") and SHALL NOT show the person's own role. A row swipe SHALL tick once, where the device can vibrate and haptics are on, each time it reaches the distance at which letting go acts.

#### Scenario: The date sheet on a Sunday
- **WHEN** the person opens a task's date sheet on a Sunday, with weeks starting on Monday
- **THEN** it offers Today and Tomorrow, and neither This weekend nor Next week

#### Scenario: Subtasks on a 390 px phone
- **WHEN** a task with three subtasks, one done, opens on a 390 px phone
- **THEN** the subtasks head reads "Subtasks 1 of 3" on one line, with the One at a time switch, and no bar or percentage

#### Scenario: A shared project
- **WHEN** the owner of a project with three members opens it on a phone
- **THEN** the line under its title reads "18% done · 3 members"

#### Scenario: Swipe to complete
- **WHEN** the person swipes a row to the right past the distance where letting go completes it
- **THEN** the device ticks once, and once more only if the finger goes back under that distance and past it again

## MODIFIED Requirements

### Requirement: The task page's bar
On a phone the task page's bar SHALL hold Back, named by the list the task was opened from, and the task's menu, and no other control. When the task was opened from a list, the menu SHALL start with Next task, carrying the task's place in the list ("4 of 10"), and Previous task, each disabled at the list's end; `j` and `k` SHALL step as before. The menu SHALL NOT offer Attach or Add a link, which the Attach chip holds.

#### Scenario: Step from the menu
- **WHEN** the person opens the fourth of ten tasks of Today on a phone, opens the menu and chooses Next task
- **THEN** the fifth task's page shows in place, and its menu says "5 of 10" once, under Next task

#### Scenario: Attach from the chip only
- **WHEN** the person opens the menu of a task they may change on a phone
- **THEN** the menu offers neither Attach nor Add a link, and the Attach chip under the cards offers both
