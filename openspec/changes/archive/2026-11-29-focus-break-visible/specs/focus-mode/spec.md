## MODIFIED Requirements

### Requirement: Focus screen
The app SHALL offer a Focus screen at `/focus` and `/focus/<task id>`, reachable from the command palette, the task panel's menu ("Focus on this task") and `g` then `Shift+F`. It SHALL show one open task as one centred stage, in this order:
1. the task's project, small and muted;
2. its title, large, clamped to three lines with the whole title in its accessible name;
3. its next open subtask as one line that can be ticked, when it has one;
4. a large timer (during a break, "Break · N min" in its place, as "Break in sight" says);
5. one state line naming the mode where it matters, the phase and the cycle position (none while a break runs);
6. the session's controls.

The notes and the full subtask checklist SHALL be behind one "Notes and subtasks" disclosure under the controls, closed by default, its state remembered on the device only. There SHALL be no task list, no card around the timer and no printed shortcut line on screen (unless the user's "Show shortcut hints" preference is on). It reads local rows only, works offline, and follows changes to the task from other devices as they sync. No op is written for showing it.

#### Scenario: Open from a task
- **WHEN** the user opens the menu of the task "Write the report" in its panel and picks "Focus on this task"
- **THEN** `/focus/<its id>` opens showing that task's project and title, its next open subtask, and the timer ready and not running, with the notes behind "Notes and subtasks"

#### Scenario: Notes edited elsewhere
- **WHEN** the Focus screen shows a task with "Notes and subtasks" open, and another device edits its notes, which sync
- **THEN** the notes on the Focus screen change without a reload and the timer keeps running

#### Scenario: Task completed elsewhere
- **WHEN** the shown task is completed or moved to the Trash on another device while a session runs
- **THEN** the session ends as if the task had been completed here, the done state names the task, and the next task of the focus list is offered

#### Scenario: Offline
- **WHEN** the device has no network connection
- **THEN** the Focus screen opens, a session starts, runs and finishes, and nothing is lost

#### Scenario: Tick the next subtask
- **WHEN** the stage shows the next subtask "Collect the merged PRs" and the user ticks it
- **THEN** the subtask is completed with Undo, the stage shows the following open subtask, and the timer keeps running

#### Scenario: Disclosure remembered
- **WHEN** the user opens "Notes and subtasks", leaves Focus and opens it again on another task on the same device
- **THEN** the disclosure is open


### Requirement: Focus screen layout
The Focus screen SHALL use the page template with the title "Focus", no secondary text, no visible header action other than its overflow menu, and an overflow menu holding the mode, "Change task", the noise toggle, "Today's sessions", Settings and Help. Start, Pause, Resume, Complete, Take a break, End the break, Stop and Next task SHALL be on the stage under the timer, with exactly one of them as the primary button. The content column is the only scroll region. The stage SHALL be centred, vertically too from 768 px, and the timer and the task fit a 360 px wide screen without horizontal scrolling. It adds no primary sidebar destination by default: Focus is listed in the More group, and becomes a primary destination only when the user promotes it.

#### Scenario: Phone width
- **WHEN** the Focus screen is shown on a 360 px wide screen with a task that has long notes and "Notes and subtasks" open
- **THEN** the title, the timer, its controls and the notes are shown in one column and only the content column scrolls

#### Scenario: Menu
- **WHEN** the user opens the header's menu
- **THEN** it lists Pomodoro, Flowtime and Countdown with the current one checked, "Change task", "Noise on" (or "Noise off" while noise is chosen), "Today's sessions", Settings and Help

#### Scenario: Not a primary destination by default
- **WHEN** a user who promoted nothing opens the app
- **THEN** Focus is listed in the More group and not among the primary destinations

#### Scenario: One title
- **WHEN** a Pomodoro session runs
- **THEN** the header reads "Focus" alone, and the state line under the timer reads "Pomodoro · Work · 2 of 4"

#### Scenario: A break is the same stage
- **WHEN** a work session ends and the short break starts
- **THEN** the stage stays, the title is dimmed, the timer reads "Break · 5 min" in place of the digits, no state line repeats it, the primary button reads "End the break", and no other screen or dialog opens

## ADDED Requirements

### Requirement: Break in sight
While a break runs, the Focus screen SHALL show it in place of the timer's digits as "Break · N min": the minutes left, rounded up and without seconds, so it changes once a minute and never reads 0 while the break runs. It SHALL NOT be hidden from assistive technology, and the announcements of "Accessible timer" are unchanged. A paused break SHALL show the same line with "Paused" under it.

On every other screen, while the user's Focus session is on a break (running or paused) and no time entry runs, the running indicator SHALL show the break in the pill a running entry uses: "Break 4:32", the time left in minutes and seconds in tabular figures, ticking every second while the break runs; a paused break SHALL read "Break paused 4:32" and hold still. From 768 px the pill SHALL take the account name's place in the sidebar footer, its body SHALL open the Focus screen with the break, and an "End the break" control inside it SHALL end the break exactly as the Focus screen's End the break does; on the icon rail the pill SHALL show the time alone, named "Focus", with "Go to Focus" and "End the break" in its menu. Below 768 px the bar's pill SHALL read "Break 4:32" and open the Focus screen. The body's and the bar's accessible names SHALL be "Go to Focus" followed by the break in minutes ("Go to Focus: Break · 5 min", with "· Paused" for a paused break), so no name changes more than once a minute; the seconds are visible only, and the ticks SHALL never be announced. A running entry keeps its own pill. The Focus screen itself shows no break pill.

Ending a break by hand, from the screen or the pill, SHALL show the break's done state ("Break over", with "Start the next session" first) and start nothing on its own. The pill reads the device's Focus session and its clock, works offline, and follows a break started or ended on another device after sync; ending the break writes the session like any other change of it, through the outbox, converging by last-writer-wins.

#### Scenario: Break on the Focus screen
- **WHEN** a Pomodoro work session ends, the 5 minute short break starts, and 30 seconds pass
- **THEN** the stage reads "Break · 5 min" with no ticking digits, the title is dimmed, and the one primary button reads "End the break"; a minute later it reads "Break · 4 min"

#### Scenario: Break elsewhere
- **WHEN** the break has 4 minutes 32 seconds left and the user is on Today at 1280 px
- **THEN** the sidebar footer shows the pill "Break 4:32" in the account name's place, named "Go to Focus: Break · 5 min", with "End the break" inside it, and activating its body opens the Focus screen with the break, where no pill is shown

#### Scenario: End the break from the pill
- **WHEN** the user activates "End the break" inside the pill on Today
- **THEN** the break ends as it does on the Focus screen, the user stays on Today, the pill gives way to the account name, no session starts, and the Focus screen shows "Break over" with "Start the next session"

#### Scenario: Break on a phone
- **WHEN** the same break runs on a 390 px screen and the user taps the bar's "Break 4:32"
- **THEN** the Focus screen opens with the break and its "End the break" button

#### Scenario: Break runs out elsewhere
- **WHEN** the break runs out while the user is on Today
- **THEN** the pill gives way to the account name, and the Focus screen shows "Break over" (or, with "Start the next session automatically" on, the next session, as before)

#### Scenario: Paused break
- **WHEN** the user pauses the break on the Focus screen and goes to Today
- **THEN** the stage showed "Break · 5 min" with "Paused" under it and Resume first, and the pill reads "Break paused 4:32" without ticking

#### Scenario: An entry tracked during the break
- **WHEN** the user starts tracking a task with `y` during the break
- **THEN** the pill shows that entry with its Stop control, as before
