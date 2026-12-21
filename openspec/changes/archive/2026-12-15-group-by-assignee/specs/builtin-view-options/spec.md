## ADDED Requirements

### Requirement: Today grouped by assignee
Today's Group by SHALL offer **Assignee** after Label when at least one other person shares a project with the user, or while Today is grouped by it. Grouped by assignee, the day's own tasks SHALL use the headings and order of a saved view's assignee grouping ("You", each other person by name, "Other", "Unassigned"), each task once, with Earlier, Blocked, Waiting for a slot and Done today in their places as under every other chosen grouping. The headings SHALL take no drops; a move SHALL stay within its group and change only the day's own order. The choice SHALL be stored as `today_group_by` `assignee` in the user's preferences; a client that does not know it SHALL show Time of day without rewriting it.

#### Scenario: Today by assignee
- **WHEN** Today holds a task due yesterday, one due today assigned to the user and one due today without an assignee, and the user chooses Group by Assignee
- **THEN** Today shows Earlier with the late task, then "You" with the user's task, then "Unassigned" with the other
