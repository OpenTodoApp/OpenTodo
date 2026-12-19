## ADDED Requirements

### Requirement: Remove origin from several tasks
The bulk menu SHALL offer "Remove origin" while two or more tasks are ticked, at least one of them has an origin and every one of them may be changed. Choosing it SHALL clear the origin of every ticked task that has one, as one step with Undo, and SHALL leave the other tasks unchanged. It works offline and converges like any edit of the origin field.

#### Scenario: Thousands of imported tasks
- **WHEN** the user ticks every task of a list imported from Todoist and chooses "Remove origin"
- **THEN** none of them has an origin any more, the toast names how many tasks changed, and Undo puts every origin back

#### Scenario: Not for one task
- **WHEN** one task is ticked
- **THEN** the bulk menu does not offer "Remove origin"; the task panel's header menu does
