## ADDED Requirements

### Requirement: Query conditions for Unfinished and In Progress
The **Unfinished** and **In Progress** views SHALL each offer a query filter with keyword search (title and description), project (multi-select, including tasks without a project), section (multi-select, drawn from the selected projects), assignee (multi-select, including unassigned tasks), labels (the fixed Type group 需求/优化/缺陷 and Side group 大屏/后台/APP, plus other live labels), and required completion date range. **Unfinished** SHALL also offer days overdue (1–7, 8–30, over 30); **In Progress** SHALL also offer due window (due today, within 7 days, this month, later, no deadline).

#### Scenario: Values within a condition are OR
- **WHEN** the person selects two projects in the project condition
- **THEN** tasks in either selected project match that condition.

#### Scenario: Conditions combine with AND
- **WHEN** the person selects a project and an overdue bucket in Unfinished
- **THEN** only tasks that match both appear.

#### Scenario: Undated tasks in In Progress
- **WHEN** In Progress is filtered to due within 7 days
- **THEN** tasks without a required completion date do not appear; selecting no deadline shows only those tasks.

### Requirement: Active filters, counts and sidebar stability
While any condition is active, the top of the view SHALL show the active conditions, **Clear filters** and the live result count. Clearing SHALL restore the full view. Filters SHALL NOT change the sidebar counts.

#### Scenario: Clear filters
- **WHEN** the person activates **Clear filters**
- **THEN** the view lists every task of its partition again and the sidebar counts remain as before.

### Requirement: Deadline column and default order
Rows of **Unfinished** and **In Progress** SHALL show the required completion date as a date column. With no other order chosen, **Unfinished** SHALL order by deadline from earliest (most overdue) first, and **In Progress** SHALL order by deadline from soonest first with tasks without a deadline last.

#### Scenario: Overdue order
- **WHEN** Unfinished lists tasks with different deadlines
- **THEN** the earliest deadline is the first row.

#### Scenario: Undated tasks last
- **WHEN** In Progress lists dated and undated tasks
- **THEN** the soonest deadline is first and tasks without a deadline are last.
