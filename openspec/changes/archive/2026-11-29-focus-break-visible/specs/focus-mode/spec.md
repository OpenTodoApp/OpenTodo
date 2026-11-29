## MODIFIED Requirements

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

On every other screen, while the user's Focus session is on a break (running or paused) and no time entry runs, the running indicator SHALL show the break in the pill a running entry uses: "Break 4:32", the time left in minutes and seconds in tabular figures, ticking every second while the break runs. From 768 px the pill SHALL take the account name's place in the sidebar footer, its body SHALL open the Focus screen with the break, and an "End the break" control inside it SHALL end the break exactly as the Focus screen's End the break does; on the icon rail the pill SHALL show the time alone, with "Go to Focus" and "End the break" in its menu. Below 768 px the bar's pill SHALL read "Break 4:32" and open the Focus screen. The body's and the bar's accessible names SHALL be "Go to Focus" followed by their visible text, and the ticks SHALL never be announced. A running entry keeps its own pill. The Focus screen itself shows no break pill.

Ending a break by hand, from the screen or the pill, SHALL show the break's done state ("Break over", with "Start the next session" first) and start nothing on its own. The pill reads the device's Focus session and its clock, works offline, and follows a break started or ended on another device after sync; ending the break writes the session like any other change of it, through the outbox, converging by last-writer-wins.

#### Scenario: Break on the Focus screen
- **WHEN** a Pomodoro work session ends, the 5 minute short break starts, and 30 seconds pass
- **THEN** the stage reads "Break · 5 min" with no ticking digits, the title is dimmed, and the one primary button reads "End the break"; a minute later it reads "Break · 4 min"

#### Scenario: Break elsewhere
- **WHEN** the break has 4 minutes 32 seconds left and the user is on Today at 1280 px
- **THEN** the sidebar footer shows the pill "Break 4:32" in the account name's place, named "Go to Focus: Break 4:32", with "End the break" inside it, and activating its body opens the Focus screen with the break, where no pill is shown

#### Scenario: End the break from the pill
- **WHEN** the user activates "End the break" inside the pill on Today
- **THEN** the break ends as it does on the Focus screen, the user stays on Today, the pill gives way to the account name, no session starts, and the Focus screen shows "Break over" with "Start the next session"

#### Scenario: Break on a phone
- **WHEN** the same break runs on a 390 px screen and the user taps the bar's "Break 4:32"
- **THEN** the Focus screen opens with the break and its "End the break" button

#### Scenario: An entry tracked during the break
- **WHEN** the user starts tracking a task with `y` during the break
- **THEN** the pill shows that entry with its Stop control, as before
