## ADDED Requirements

### Requirement: iPhone Today and Inbox widget sizes

The iPhone Today and Inbox home-screen widgets SHALL offer Small, Medium and Large with the same widget identities. Small SHALL show up to three task titles and the count, with titles wrapping to two lines and a slim priority-coloured pipe beside each title, without leading circles or per-row actions. A separate headerless Small Today widget SHALL be offered as “Today: More” and show up to four task titles. Medium SHALL keep the existing five-row layout. Large SHALL use the same task-row details, links and completion behavior as Medium and show up to eight rows. All sizes SHALL retain the existing source of data and SHALL hide task content while the account is locked.

#### Scenario: Small widget opens its list

- **WHEN** a person adds the Small Today or Inbox widget with an unlocked publication and taps it
- **THEN** it shows the count and up to three titles before opening the matching list when tapped

#### Scenario: Large shows a longer list

- **WHEN** a person adds a Large Today or Inbox widget and eight or more visible rows are available
- **THEN** the widget shows up to eight rows with the same row interactions as Medium

#### Scenario: Choose more Today tasks

- **WHEN** a person chooses the “Today: More” widget
- **THEN** the Small widget hides the Today header and shows up to four task titles

#### Scenario: Locked widgets show counts only

- **WHEN** the publication is locked
- **THEN** none of the three sizes shows task titles or completion controls
