## ADDED Requirements

### Requirement: A row's menu nests and un-nests the task
In a tree list the person may reorder (the Inbox, a project in its List layout), the row's menu SHALL offer "Make subtask of “…”", naming the task above it at the same level that Tab would make its parent, and "Move out of “…”", naming its parent, which Shift+Tab would leave, each only where that key would act. Each SHALL write what the key writes, as one step with Undo. The native row's More actions… opens this menu, so the apps reach them without a sideways drag.

#### Scenario: Make a subtask from the menu
- **WHEN** a project lists "Plan the trip" above "Book the hotel" at the top level and the person opens the menu of "Book the hotel" and chooses Make subtask of “Plan the trip”
- **THEN** "Book the hotel" shows under "Plan the trip", and Undo puts it back

#### Scenario: Nothing to nest under
- **WHEN** the person opens the menu of a project's first top-level task
- **THEN** the menu offers neither item
