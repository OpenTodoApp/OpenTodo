## ADDED Requirements

### Requirement: A new task that lands in another list
After a task is added from a list page's quick add outside the Inbox, when the new task does not show in that list (its line gave it another date or another project), the app SHALL show the toast "Added to {where}" with its day, its project or the Inbox, and an **Open** action that opens the task as its page with Esc going to its own list. The toast SHALL NOT take focus from the quick add and SHALL be replaced by the next add's toast. The Inbox's own note and the out-of-sight note of a row added to the same list SHALL stay as they are.

#### Scenario: Another project
- **WHEN** the user adds "Mow the lawn #Garden" from the quick add of the project "House"
- **THEN** the toast reads "Added to Garden" and Open opens "Mow the lawn"

#### Scenario: Same list
- **WHEN** the user adds a task that shows in the list in view
- **THEN** no "Added to" toast with Open appears
