# Spec Delta

## ADDED Requirements

### Requirement: Saved people in the assignee picker
While People is on, the assignee picker SHALL list the user's saved people under "Not in the app", together with the names already used on tasks, each name once whatever its case. Picking a saved person SHALL set `waiting_on` and `waiting_since` as picking a name does and link the person to the task as `waiting`, in one step of undo history, offline too. The link SHALL count only while the task waits on the name it was made with. A typed name that is not a saved person SHALL still be accepted. Concurrent picks converge by last-writer-wins on `waiting_on`.

#### Scenario: Picking a saved person
- **WHEN** Ada picks Marco, a saved person, for "Boiler quote"
- **THEN** the row reads "Marco · today", the task is under Waiting on, on Marco's page, and one Undo takes both back

#### Scenario: The wait ends on an older client
- **WHEN** a client that does not know people clears `waiting_on` on that task
- **THEN** the task leaves Waiting on, on Marco's page
