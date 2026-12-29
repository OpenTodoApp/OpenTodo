## ADDED Requirements

### Requirement: Tasks without a date first or last
Display options on a project page, a label page and the Inbox SHALL offer, under More options, **No date** with "At the bottom", the default, and "At the top". With "At the top", an order by due date, deadline or a date custom field SHALL put the tasks without that date first in either direction, and Group by due date or deadline SHALL put the "No date" group first; the dated tasks and groups SHALL keep their order. The choice SHALL be stored with the page's other display options (`undated` on the project's personal prefs and on the label, `inbox_undated` on the user's prefs, "first" or empty) and synced like them. Today and Upcoming SHALL NOT offer it.

#### Scenario: Undated tasks first
- **WHEN** a project ordered by due date has Pay rent due tomorrow, Call Anna due next week and Read a book without a date, and the user picks No date → At the top
- **THEN** the list reads Read a book, Pay rent, Call Anna, and on the user's other device after sync too

#### Scenario: No date group first
- **WHEN** the Inbox is grouped by due date and No date is At the top
- **THEN** the "No date" group is the first group, above Today

#### Scenario: Default unchanged
- **WHEN** a user never changed No date
- **THEN** tasks without a date stay at the end, as before
