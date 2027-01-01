## MODIFIED Requirements

### Requirement: Nest subtasks in Today and Upcoming
With Nest subtasks on, Today and Upcoming SHALL list a subtask under its parent when the parent is listed in the same group, indented one level per depth, with the collapse toggle, the per-device collapsed state and the Left and Right keys of a project's tree, and announced with its level as in a project. A subtask whose parent is not listed in that group SHALL stay a row of its own with the breadcrumb naming its parent. The chosen order SHALL apply to the group's top-level rows, and subtasks SHALL keep their manual order under their parent. With nesting off, both views SHALL list subtasks flat as before.

On the Today view itself, with nesting on, a task in one of the day's ordinary groups SHALL also show its eligible subtasks as context, at every depth: its eligible direct subtasks under it, and under each contextual row its own eligible subtasks. An eligible subtask SHALL be open, visible under the existing workspace, project, assignee and duration filters, outside Today membership, and either undated or scheduled only on future days. A parked Someday task SHALL keep its existing placement. Context rows SHALL follow the parent's tree and collapse state, and a contextual row with contextual rows under it SHALL have the same collapse toggle and per-device collapsed state. A task that is in Today itself SHALL keep its own row and SHALL never be listed under a contextual row. Earlier, Blocked, Waiting for a slot and Done today SHALL retain their existing contents. Upcoming SHALL keep its existing membership and nesting rules.

A contextual row SHALL show its own future date information when present, have a visually secondary title and be announced as a contextual subtask on keyboard focus. It SHALL support individual completion, opening and editing with the task's usual permissions. It SHALL be excluded from group and Today counts, time totals, slot membership, bulk selection, bulk rescheduling and Today-specific manual order while it is contextual. Showing context SHALL write no operation. The projection SHALL work offline and update when the existing task data and preferences change or sync. Individual edits SHALL use the usual task operations and convergence rules.

#### Scenario: Parent and child due today
- **WHEN** Nest subtasks is on, "Plan trip" and its subtask "Book flights" are both due today, and "Book flights" has a subtask "Compare prices" also due today
- **THEN** Today lists "Plan trip", then "Book flights" indented one level, then "Compare prices" indented two levels

#### Scenario: Parent in another group
- **WHEN** Nest subtasks is on, "Plan trip" is due yesterday and its subtask "Book flights" is due today
- **THEN** "Plan trip" is under Earlier and "Book flights" is under Today as its own row with the breadcrumb "Plan trip"

#### Scenario: Parent not in the view
- **WHEN** Nest subtasks is on and only the subtask "Compare prices" is due today
- **THEN** Today lists "Compare prices" once with its breadcrumb and does not list its parent

#### Scenario: Collapse
- **WHEN** the user selects "Plan trip" in Today with Nest subtasks on and presses Left
- **THEN** its subtasks are hidden on this device, and Today's count is unchanged

#### Scenario: Open undated and later steps

- **WHEN** a parent due today has an undated child, a child due Friday, a completed child and a child due yesterday, and nesting is on
- **THEN** the undated and Friday children appear once beneath the parent as contextual rows in manual sibling order, the Friday date appears on its row, the completed child is absent from the parent's tree and the overdue child follows Earlier's existing rules

#### Scenario: A child qualifies through another scheduling field

- **WHEN** a child is due Friday and its deadline or start brings it into Today already
- **THEN** regular Today grouping and nesting apply to the child and it is never shown twice

#### Scenario: A contextual child has its own child

- **WHEN** a Today parent has an undated child that has an undated child of its own
- **THEN** the grandchild appears as a contextual row under the child, indented two levels, and folding the child on this device hides it

#### Scenario: A grandchild due today

- **WHEN** a Today parent has an undated child whose own child is due today
- **THEN** the grandchild is a row of its own in Today with the breadcrumb naming the child, and is not listed again under it

#### Scenario: Toggle and scope

- **WHEN** the user turns Nest subtasks off or switches to Upcoming with Start with Today
- **THEN** the extra Today rows are absent and any future task that would already appear in Upcoming remains in its own day group

#### Scenario: Focus without bulk selection

- **WHEN** the user navigates to a contextual row by keyboard or uses Select all while viewing the expanded tree
- **THEN** the contextual row is individually actionable but is outside the bulk selection, with the same group count and time totals as before

#### Scenario: A child changes date offline

- **WHEN** the user opens a contextual child and sets its date to today offline
- **THEN** the one ordinary task row replaces the contextual row and the count follows normal Today membership, with the date change and result following the existing sync behavior
