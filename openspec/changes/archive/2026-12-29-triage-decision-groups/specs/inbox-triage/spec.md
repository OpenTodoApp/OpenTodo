## ADDED Requirements

### Requirement: Decisions in groups from 768 px
From 768 px the triage's decisions SHALL be four groups in this order: When (Today, Schedule, Someday), Where (Move, Labels, Delegate), Done (Complete, Trash), then Back, Skip and Open last. Groups SHALL be separated by a gap wider than the one between their buttons, wrap whole, and be toolbar groups named When, Where and Done. Keys, names, Today's primary style and every write stay as they are, offline too.

#### Scenario: The row at 1280 px
- **WHEN** the triage shows a task at 1280 px
- **THEN** the decisions read Today, Schedule, Someday | Move, Labels, Delegate | Complete, Trash, then Back, Skip and Open last, on the next line when they do not fit after Trash, each with its key

#### Scenario: Wrapping at 768 px
- **WHEN** the triage shows a task at 768 px in German
- **THEN** the row wraps between groups, never inside one, and nothing scrolls sideways

#### Scenario: Screen reader
- **WHEN** a screen reader user tabs from the card to Move
- **THEN** Move is announced in the group "Where", with its key `m`

#### Scenario: Keys unchanged
- **WHEN** the user presses `y` on a task
- **THEN** it moves to Someday and the next task is shown, exactly as before this change

#### Scenario: A phone
- **WHEN** the triage is shown at 390 px
- **THEN** the decisions are the phone's bar, unchanged by this requirement

### Requirement: The card shows open subtasks
The triage card SHALL list the task's open subtasks under its notes, read-only, in their order: up to five titles, then "and N more" when there are more. A task without open subtasks SHALL show nothing for them. The list SHALL read local data, so it is the same offline and follows subtasks added on another device after sync.

#### Scenario: Two open subtasks
- **WHEN** the triage shows "Paint the fence" with the open subtasks "Buy primer" and "Sand the boards"
- **THEN** the card lists both under the notes, and neither has a checkbox or can be edited there

#### Scenario: Many subtasks
- **WHEN** the task has eight open subtasks and two done ones
- **THEN** the card lists the first five open ones and "and 3 more"

#### Scenario: No subtasks
- **WHEN** the task has no open subtask
- **THEN** the card shows its title, notes, date, labels and reminders as before, with no empty list

#### Scenario: Added elsewhere
- **WHEN** a subtask is added to the shown task on another device
- **THEN** it appears in the card after sync, without the triage moving on
