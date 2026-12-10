## ADDED Requirements

### Requirement: Habit times
A task SHALL have the additive field `habit_times`, a sorted list of at most 6 distinct `"HH:MM"` times, empty by default, plaintext and converging by last-writer-wins, editable offline. When it is set, its first time SHALL be the habit's due time. A habit with zero or one time SHALL behave as before this change. With two or more times, each time SHALL be an instance of each scheduled day. A habit without `habit_times` SHALL keep its meaning from before this change: one check-in keeps the day, and its later reminder times are reminders only.

#### Scenario: One time
- **WHEN** a habit has one time, 08:00
- **THEN** one check-in keeps the day, as before

#### Scenario: Old habit with several reminders
- **WHEN** a habit saved before this change has Remind me at 08:00 and Another time 12:00 and 20:00, and no `habit_times`
- **THEN** one check-in keeps the day, and its 12:00 and 20:00 reminders still fire as before

#### Scenario: Two devices edit the times
- **WHEN** two offline devices each save different times for the same habit and then sync
- **THEN** both devices show the times saved last

### Requirement: Habit instances
For a habit with two or more times, each instance SHALL be checked in, done tiny or skipped on its own, offline too, and recorded as a `habit_instance` row with an id derived from the habit, the day and the time, so two devices acting on the same instance converge on one row by last-writer-wins. An instance SHALL never appear as a task. The day SHALL be kept when every instance is done, as tiny when any instance was tiny, and the day's record SHALL be written in the same batch as the instance that completes it, with one Undo. A skipped instance SHALL mean the day is not kept. Skip this day SHALL still excuse the whole day. A whole-day Done, Tiny, Skipped or Clear SHALL set every instance of the day, and a day with a done record SHALL read as every instance done. A partly done day SHALL show its share, and SHALL count as missed for streaks and strength once it is over. An amount habit SHALL keep counting its amount, its times only placing its reminders and calendar blocks.

#### Scenario: All done
- **WHEN** a habit has times 09:00, 13:00 and 18:00 and all three are checked in
- **THEN** the day is kept and the habit's mark is full

#### Scenario: Partly done
- **WHEN** two of three instances are checked in and the day ends
- **THEN** the day shows 2 of 3 and is missed for the streak

#### Scenario: Skipping an instance
- **WHEN** one instance is skipped and the other two are done
- **THEN** the day is not kept

#### Scenario: Tiny
- **WHEN** every instance is done and one was the tiny version
- **THEN** the day is kept as tiny

#### Scenario: Two devices, one instance
- **WHEN** two offline devices both check in the 13:00 instance and then sync
- **THEN** there is one row for that instance and the day's share counts it once

#### Scenario: Whole-day check-in from an older client
- **WHEN** a client that does not know instances checks the habit in for today
- **THEN** every device shows today's instances done and the day kept

### Requirement: Moving an instance
An instance SHALL be movable to another time of its own day, for that day only, by dragging its calendar block or with Move to… in its menu, offline too, with Undo. Moving it back to its set time SHALL clear the move.

#### Scenario: Move
- **WHEN** today's 14:00 instance is dragged to 16:30
- **THEN** its block is at 16:30 today, and tomorrow's instance is at 14:00

### Requirement: Reminders follow the times
A habit with times SHALL have one reminder setting for all of them: off, at the time, or 5, 10, 15 or 30 minutes before, written as one reminder per time with ids derived from the habit and the time's place. A reminder SHALL not fire for an instance that is done, tiny, skipped or moved. A moved instance SHALL get a one-off reminder at its new time, written by the device with the move and removed when the instance is moved back, checked in or skipped. A reminder's Done SHALL check in the instance it stands for; on an amount habit it SHALL add a step, as before.

#### Scenario: Done early
- **WHEN** the 14:00 instance is checked in at 13:00 with reminders at the time
- **THEN** no reminder fires at 14:00 that day

#### Scenario: Moved
- **WHEN** today's 14:00 instance is moved to 16:30 with reminders 10 minutes before
- **THEN** its reminder fires at 16:20 today, not at 13:50

#### Scenario: Done on a reminder
- **WHEN** the 13:00 reminder of a habit with times 09:00, 13:00 and 18:00 fires and the person chooses Done
- **THEN** the 13:00 instance is done, and the 18:00 reminder still fires

### Requirement: Instances on screen
Today's habit card SHALL fill by the day's share of instances, show done of total, and check in the next pending instance, named for its time. The calendar SHALL draw a block per instance at its time, done ones as completed and skipped ones struck through, and SHALL project a block per set time on future days. The Habits screen, the habit page and the phone SHALL draw a partly done day as a share-filled mark. All of it SHALL render from the device's rows, offline too.

#### Scenario: Today
- **WHEN** a habit with times 09:00, 13:00 and 18:00 has the 09:00 instance done
- **THEN** its card shows 1 of 3, a third filled, and pressing it checks in the 13:00 instance

#### Scenario: Calendar
- **WHEN** the person opens Day for today
- **THEN** the habit has blocks at 09:00, 13:00 and 18:00, the 09:00 one drawn as completed

## MODIFIED Requirements

### Requirement: More reminder times a day
The habit form SHALL offer **Times**, up to six distinct times a day, and **Remind** (off, at the time, or 5, 10, 15 or 30 minutes before). Saving SHALL write `habit_times`, make the earliest time the habit's due time, and write one reminder per time at the chosen offset before it, the first with the id of "A reminder in the habit form" and each other one at its minutes after the due time with ids derived from the habit and the time's place, so two devices end with the same reminders; all in the form's one batch with one Undo. The form SHALL show them again in order; a time removed SHALL remove its reminder; Remind off SHALL remove them all and keep the times. A habit saved before this change SHALL open with its reminder times as Times. A reminder's **Done** on a habit SHALL be the habit's check-in: one step of a daily amount, the instance of its time for a habit with two or more times, or else the day done; on an amount habit the later reminders of the day SHALL still fire while the amount is not reached. It SHALL work offline.

#### Scenario: Push-ups three times a day
- **WHEN** Push-ups has a daily amount of 30 with each check adding 10, Times 10:00, 15:00 and 20:00 with Remind at the time, and the person chooses Done on the 10:00 reminder
- **THEN** today's amount is 10 of 30, and the 15:00 and 20:00 reminders still fire today

#### Scenario: Remove a time
- **WHEN** the person removes 15:00 from Push-ups and saves
- **THEN** Push-ups reminds at 10:00 and 20:00 only

#### Scenario: Remind before
- **WHEN** a habit has Times 09:00 and 18:00 and Remind 10 minutes before
- **THEN** it reminds at 08:50 and 17:50 each scheduled day
