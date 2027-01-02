## ADDED Requirements

### Requirement: Link an existing task to an event
While the person types under an event's Tasks, the event SHALL offer up to five open tasks that match and are not habits nor already linked to it. Choosing one SHALL link it to the event and move it to the event's day, keeping its time; Enter SHALL still add a new task.

#### Scenario: Link a task that exists
- **WHEN** the person types "agenda" under a meeting's Tasks and chooses "Print the agenda", due on 1 December at 09:30
- **THEN** the task follows the meeting, due on the meeting's day at 09:30, and the event lists it
