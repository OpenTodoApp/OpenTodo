## ADDED Requirements

### Requirement: Flowtime break ratio
In Flowtime, a break SHALL last one minute for every N minutes of the work just done, rounded to whole minutes and at least one, where N is the person's **Flowtime break** setting, 1 to 6 (shown as 1:1 to 1:6), 5 by default. It SHALL be stored as the synced preference `user_prefs.focus_flow_ratio`, written offline first and converging by last-writer-wins; a missing or out-of-range value SHALL read as 5 and be kept. Focus settings SHALL offer the choice while the mode is Flowtime. Pomodoro and Countdown SHALL keep their own breaks.

#### Scenario: A break for the work done
- **WHEN** the Flowtime break is 1:3 and the user takes a break after 30 minutes of work
- **THEN** the break runs 10 minutes

#### Scenario: Default
- **WHEN** a user who never changed the setting takes a break after 90 minutes of Flowtime work
- **THEN** the break runs 18 minutes

## MODIFIED Requirements

### Requirement: Break reminder
A break reminder SHALL be a personal setting, off by default, with a length in minutes (default 90). While it is on and a work session has run for that long of continuous tracked work, the app SHALL show a notice on every screen offering "Take a break", which ends the session's work (stopping its entry) and starts a break, and "Not now", which dismisses it for the same length again. Pauses do not count as work; a break resets the count.

#### Scenario: Off by default
- **WHEN** a user who never changed the setting works for three hours in Flowtime
- **THEN** no reminder is shown

#### Scenario: Reminder after 90 minutes
- **WHEN** the reminder is on at 90 minutes, a Flowtime session has run 90 minutes without a break, and the user is in the Inbox
- **THEN** the notice appears there with "Take a break" and "Not now", reachable from the keyboard

#### Scenario: Take a break
- **WHEN** the user picks "Take a break"
- **THEN** the session's time entry stops, the Focus screen (when shown) runs the break (in Flowtime, sized by its break ratio), and the count starts again after the break

#### Scenario: Not now
- **WHEN** the user picks "Not now" at 90 minutes
- **THEN** the notice closes and comes back at 180 minutes of continuous work
