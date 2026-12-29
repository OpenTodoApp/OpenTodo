## ADDED Requirements

### Requirement: Move to the Trash in the Change tasks editor
The editor of a Change tasks step SHALL offer **Move to the Trash**, which sets the step's `trash` and moves the found tasks to the Trash when the routine runs, with the run's Undo. An automation rule's actions SHALL NOT offer it. A routine whose only step is such a Change tasks step SHALL be stored as steps, never in the old rule form. The step's summary SHALL read "moves to the Trash".

#### Scenario: Sweep completed tasks
- **WHEN** a routine finds `completed before 30 days ago` and its Change tasks step has Move to the Trash on
- **THEN** a run moves those tasks to the Trash, and Undo on the run brings them back
