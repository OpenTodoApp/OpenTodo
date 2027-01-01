## ADDED Requirements

### Requirement: Find a task in the planning list
The planning list SHALL offer a field that, while it holds text, lists the open tasks of every project whose title or description holds every typed word, case and accents aside, instead of the chosen source, at most as many as the list shows. They SHALL be dragged and placed like the list's other tasks. Emptying the field SHALL show the chosen source again.

#### Scenario: A task in another project
- **WHEN** the planning list shows the Inbox and the person types "fence"
- **THEN** it lists "Paint the fence" from the Home project, ready to place
