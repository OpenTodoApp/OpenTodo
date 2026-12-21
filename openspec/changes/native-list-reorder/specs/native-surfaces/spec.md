## MODIFIED Requirements

### Requirement: Native lists on Android
With Native screens on, Inbox, Upcoming, a project in its List layout and a label in the Android app SHALL be native surfaces that show what the phone lists show, in the same order and with the same words: the groups and sections with their headings and counts, the rows with their details, the empty state, Upcoming's week of days under its title (drawn as the phone draws it: fixed circles that stay pinned under the header), each Upcoming day's events, a project's colour, sections, folds and completed tasks, and a label's colour. Rows SHALL behave as in the native Today: complete with a tap on the circle or a swipe right, schedule with a swipe left, the row's actions on a hold (Move to project among them), reorder by a hold and a move as "Native lists reorder by a drag" says, the task's page on a tap, and Undo. Folding a section SHALL be stored where the web list stores it. Every change SHALL be an intent the web app applies through its own operations, offline included. Lists in other layouts and the other lists stay web pages inside the native frame.

#### Scenario: Complete in the Inbox
- **WHEN** the person swipes a task to the right in the native Inbox
- **THEN** the row leaves, a message offers Undo, and the laptop shows the task completed after the next sync

#### Scenario: Upcoming's week
- **WHEN** Upcoming lists five tasks tomorrow and one on the third day, and the person taps the third day
- **THEN** tomorrow and the third day show one dot each, the other days none; the third day is marked in the accent and the list scrolls until its heading is just under the week, which stays pinned under the header while the list scrolls

#### Scenario: A day with nothing planned
- **WHEN** the person taps a day of Upcoming's week without tasks
- **THEN** the day is marked, "Nothing planned" shows under the week and the list does not move

#### Scenario: A folded section
- **WHEN** the person folds the section "Later" of a project in the native list
- **THEN** its rows hide at once, the heading keeps its count, and the section is still folded the next time the project opens on this phone, natively or in the web list

#### Scenario: Move to a project
- **WHEN** the person holds a row in the native Inbox and chooses Move to project, then picks "Home"
- **THEN** the project picker of the web app opens over the list, the task moves to Home with Undo, and the row leaves the Inbox

#### Scenario: A board
- **WHEN** a project is shown as a board
- **THEN** its web board shows inside the native frame, and switching it back to List shows the native list

## ADDED Requirements

### Requirement: Native lists reorder by a drag
With Native screens on, in the Android and iPhone apps, a hold and a move SHALL reorder a row among the rows of its section in Upcoming, the Inbox, a project in its List layout the person may edit, and a label, where the web list lets a drag reorder it: Upcoming's days of the day order, every group of a label, and the Inbox's and the project's own sections (not a sub-project's tasks, a section's Later group or Completed). The drop SHALL be written as the web list's drop writes it, with Undo: Upcoming's day order (the one Today shares), the label's own order, or the task positions of the Inbox and the project, where the task keeps its parent and goes beside a sibling and a list sorted otherwise switches to manual order in the same step. A drop the list cannot write (no sibling beside it, a task outside the order) SHALL write nothing, and the row SHALL go back. Offline the change is stored as operations and synced with the next sync, and it converges through the op log as the web list's drop does. An app that does not send the list with its drop SHALL get lists without a drag, as before.

#### Scenario: Plan tomorrow in Upcoming
- **WHEN** tomorrow lists "Call Ada" above "Book dentist" in the native Upcoming and the person holds "Book dentist" and moves it above "Call Ada"
- **THEN** the rows stay in the new order, a message offers Undo, and Upcoming in the web app shows the same order after the next sync

#### Scenario: A subtask stays under its parent
- **WHEN** the person drags a project's task to just below the first subtask of another task
- **THEN** it goes beside the row above it only if that is its sibling; a top-level task between two subtasks writes nothing and goes back

#### Scenario: An older app
- **WHEN** an app from before this change shows the native Inbox
- **THEN** its rows take no drag, as before, and nothing is written
