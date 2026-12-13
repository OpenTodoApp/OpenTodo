## ADDED Requirements

### Requirement: Flowtime session across tasks
In Flowtime, while a work session runs or is paused, moving to another task (Next task, Change task, Start focus on another task, or completing the task with Enter while a next open task of today's focus follows it) SHALL move the session to that task instead of ending it: the count SHALL go on from the session's start, and the break ratio, the break reminder and the done state SHALL count the whole session's work. The time entry of the task left SHALL end at the switch and, while the clock runs, an entry on the new task SHALL start at the same moment; a paused session SHALL move paused and start its entry when resumed. The session record SHALL sync as any change of the session. Completing a task with no next task, Done, a break, a completion that arrives from another device, and Pomodoro and Countdown sessions SHALL behave as before. Undo of Start focus SHALL bring the session back to the task it left.

#### Scenario: Next task keeps the count
- **WHEN** a Flowtime session has run 20 minutes on "Write the report" and the user presses `n`, moving to "Email Anna"
- **THEN** the timer shows 20:00 and keeps counting on "Email Anna", "Write the report" has one 20-minute entry, and a running entry on "Email Anna" starts at the switch

#### Scenario: The break counts the whole session
- **WHEN** the Flowtime break is 1:5 and the user takes a break after 20 minutes on one task and 30 on the next in one session
- **THEN** the break runs 10 minutes

#### Scenario: Completing a task in Flowtime
- **WHEN** a Flowtime session runs on A, today's focus continues with B, and the user presses Enter
- **THEN** A is completed and the session goes on with B without a done state; completing the last task of today's focus still shows the done state with the time worked

#### Scenario: Pomodoro starts over
- **WHEN** a Pomodoro session runs and the user moves to the next task
- **THEN** the session ends as before and the next task waits for Start

## MODIFIED Requirements

### Requirement: Session controls
Space SHALL start or pause the session, Enter SHALL complete the task (ending the session, except that a Flowtime session goes on with the next task as "Flowtime session across tasks" says), Esc SHALL leave the screen for the previous view (the session keeps running), `b` SHALL take a break now or end the current break, and `n` SHALL move to the next task. Every one of these SHALL also be a visible button. The same keys SHALL be listed in the cheat sheet and the keyboard guide from the registry.

#### Scenario: Start and pause
- **WHEN** the user presses Space twice with two seconds between
- **THEN** the timer runs for two seconds and stops, shows "Paused", and the button reads "Resume"

#### Scenario: Complete the task
- **WHEN** a Pomodoro or Countdown session runs and the user presses Enter
- **THEN** the task is completed through the usual completion (with its "complete parent too?" and recurrence behaviour), the session ends, and the done state shows the time worked

#### Scenario: Leave and come back
- **WHEN** a session runs and the user presses Esc, works in the Inbox for five minutes, then presses `g` then `Shift+F`
- **THEN** the previous view is shown after Esc, and the Focus screen comes back with the same task and the timer five minutes further on

#### Scenario: Typing is not intercepted
- **WHEN** focus is in the notes or a subtask title and the user presses Space
- **THEN** a space is typed and the timer does not change
