## ADDED Requirements

### Requirement: Native lists on iPhone
With Native screens on, Inbox, Upcoming, a project in its List layout and a label in the iPhone app on iOS 17 or later SHALL be native surfaces inside the native frame that show and do what the native lists on Android show and do: the groups and sections with their headings and counts, the rows with their details, the empty state, Upcoming's week and each day's events, a project's colour, dot, header line, sections, folds and completed tasks, a label's colour, the Inbox's Process, a parent's fold for its subtasks, and Display options and a project's layouts in the menu. Rows SHALL behave as in the native Today on iPhone, with Move to project in the hold menu. Every change SHALL be an intent the web app applies through its own operations. Moving between native lists SHALL draw a list shown before in this run at once, and a cold start SHALL draw the last native list left, under the rules of "Today opens at once". Lists in other layouts and the other lists stay web pages inside the native frame.

#### Scenario: Upcoming's week on iPhone
- **WHEN** Upcoming lists five tasks tomorrow and one on the third day, and the person taps the third day's pill on iPhone
- **THEN** tomorrow's pill shows three dots, the third day's one, the other days none, and the list scrolls to the third day

#### Scenario: Back to the Inbox on iPhone
- **WHEN** the person goes from the native Inbox to Today and back to the Inbox on iPhone
- **THEN** the Inbox's rows show in the first frame, then the live list

#### Scenario: A board on iPhone
- **WHEN** the person chooses Board from a native project's menu on iPhone
- **THEN** the project's web board shows inside the native frame
