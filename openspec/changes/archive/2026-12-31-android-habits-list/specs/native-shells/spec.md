## ADDED Requirements

### Requirement: Habits in one Android list widget

Android SHALL offer a scrollable Habits widget using the single Habit widget’s publication, cycle dates and offline check-in queue. The list SHALL retain checked rows for undo, show the open count inside the Today progress ring, and update the ring and rows from the same state. Pending changes SHALL converge through the existing dated receipts on reconnect. A locked publication SHALL clear all rows and actions on them.

#### Scenario: Check in while offline

- **WHEN** a person checks one of three unchecked habits while offline
- **THEN** its row stays in place, the ring shows two open and one of three done, and a later refresh or reconnect does not apply the check twice

#### Scenario: The day changes while the launcher is away

- **WHEN** a daily check expires but a weekly goal is still met
- **THEN** the restored list shows only the weekly check and the ring agrees without a server round trip

#### Scenario: The account locks

- **WHEN** a locked publication replaces an unlocked one
- **THEN** the widget hides all habit names, checks and progress, including on a reused launcher view

#### Scenario: Open and add

- **WHEN** a person taps the title, a habit row, the menu or the plus
- **THEN** the widget opens Habits, that habit, the standard widget menu or the existing new habit form respectively, and cancelling the form saves nothing

#### Scenario: Return to system appearance

- **WHEN** a person switches a Habits widget from a fixed theme and lower opacity back to system colours and full opacity
- **THEN** the header and every reused row follow the system together, including after a launcher reattaches
