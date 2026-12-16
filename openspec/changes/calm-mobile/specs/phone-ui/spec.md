## ADDED Requirements

### Requirement: Four tabs in a floating pill
On a phone the app SHALL show Today, Upcoming, Inbox and Projects as four icon tabs, each with its accessible name, in one pill that floats over the bottom of the screen, with a round New task button beside it. Root screens SHALL show Search at the top-left, and SHALL show the notifications bell only while something is unread. The tabs SHALL work offline, as every screen they open does.

#### Scenario: Switch tabs
- **WHEN** the person taps the folder icon on a 390 px phone
- **THEN** the Projects tab opens and its icon carries the accent

#### Scenario: Nothing unread
- **WHEN** the person has read every notification
- **THEN** no bell shows on Today

### Requirement: The Projects tab as cards
On a phone the Projects tab SHALL show each project as a card with its colour, its name, how many of its tasks are done out of all ("2 of 7"), a progress bar in segments and its next open task. Notes, Habits and Calendar SHALL show as tiles after the projects, each only while its feature is on, followed by New project. The counts SHALL be the device's own, so they hold offline and converge as the tasks sync.

#### Scenario: A feature off
- **WHEN** the person turns Notes off in Settings → Features and opens Projects
- **THEN** no Notes tile shows

### Requirement: Habits as one row on Today
On a phone Today SHALL show the habits as one row, "Habits" with how many are done today ("0 of 3"), that opens the Habits page, where each habit shows its full name and its reminder.

#### Scenario: Open habits
- **WHEN** the person taps Habits on Today
- **THEN** the Habits page opens with every habit's name in full

### Requirement: Remove a fact from its sheet
On a phone tapping a fact on the task page SHALL open a sheet with Change and Remove; Remove SHALL clear the fact, through an op like any edit, and the Add detail sheet SHALL offer it again.

#### Scenario: Remove a priority
- **WHEN** the person taps Priority on a task, then Remove priority
- **THEN** the Priority row leaves and Add detail offers Priority again

### Requirement: Tablet bar and panel
Between 768 and 1279 px the app SHALL show the four tabs as a floating icon rail on the leading edge and the list centred; opening a task SHALL show it in a panel that floats over the trailing side, closed by its Close button, by tapping outside it or by Escape.

#### Scenario: Open a task on a tablet
- **WHEN** the person taps a task on an 1180 px tablet
- **THEN** the task opens in the floating panel and the list stays visible beside it

## MODIFIED Requirements

### Requirement: Upcoming's week
Below 768 px, Upcoming in the phone UI SHALL show the next seven days, from tomorrow, as a strip of fixed circles under its title, each under its short weekday with one dot when the day has tasks, and the strip SHALL stay at the top, under the bar, while the list scrolls. Tapping a day SHALL mark it in the accent; a day with tasks SHALL scroll the list until that day's group is just under the strip, and a day without SHALL read "Nothing planned" under the strip. Each day's name for assistive technology SHALL start with its visible weekday and date and end with its number of tasks. The counts SHALL be the day groups Upcoming lists. Presentation only; it works offline.

#### Scenario: A busy tomorrow
- **WHEN** Upcoming lists five tasks tomorrow and one on the third day
- **THEN** tomorrow and the third day show a dot, the other five days none, and tapping tomorrow marks it and scrolls to Tomorrow

#### Scenario: Tap a day
- **WHEN** the person scrolls Upcoming and taps Monday in the strip
- **THEN** the strip is still at the top and the list scrolls until Monday's group is just under it

#### Scenario: Nothing planned
- **WHEN** the person taps a day without tasks
- **THEN** the day is marked, "Nothing planned" shows under the strip and the list does not move
