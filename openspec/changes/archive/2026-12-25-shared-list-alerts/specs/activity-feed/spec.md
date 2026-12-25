## ADDED Requirements

### Requirement: Notify me of changes to a shared list
The project menu of a shared project SHALL offer every member a check item, "Notify me of changes", off until the member turns it on. It SHALL be stored as `notify_changes` in the member's personal `project_prefs` row of that project, so it syncs to the member's own devices, converges by last writer wins and is never seen by other members. Offline, turning it on or off SHALL work as an ordinary operation that reaches the server with the next sync; until then the server acts on the value it holds. A project that is not shared SHALL NOT offer it.

While it is on, the server SHALL tell the member about every change someone else makes to the project's tasks once the batch has committed: a task added, edited, completed, reopened or deleted, or a comment added to one of its tasks. A change that only places a task (its order, its parent or its section) SHALL NOT count, nor SHALL a change the member made, nor a change to a project that is deleted. A task counts for the project named by its `project_id`. Only an account that can still see the project is told.

#### Scenario: Off by default
- **WHEN** Ben adds a task to a shared list Ana has never changed the switch on
- **THEN** Ana gets no notification for it, and the list's unread dot shows as before

#### Scenario: Turned on offline
- **WHEN** Ana turns on "Notify me of changes" for Groceries on her phone without a network, and later reconnects
- **THEN** the switch is on on her laptop after it syncs, and Ben's next change to Groceries notifies her

#### Scenario: Own changes
- **WHEN** Ana completes a task in Groceries with the switch on
- **THEN** Ana is not notified

#### Scenario: Rearranging
- **WHEN** Ben drags three tasks of Groceries into a new order
- **THEN** Ana is not notified

#### Scenario: A comment
- **WHEN** Ben comments on a task in Groceries without mentioning Ana
- **THEN** Ana is notified of a change to that task

#### Scenario: Other members do not see the switch
- **WHEN** Ana turns the switch on
- **THEN** no operation about it reaches Ben's devices

#### Scenario: Not shared
- **WHEN** Ana opens the menu of a project only she has
- **THEN** it has no "Notify me of changes" item

### Requirement: Grouped list changes in the bell
A change that notifies a member (Notify me of changes) SHALL appear in the member's bell as one entry per list, "Anna changed 3 tasks in Groceries", counting distinct tasks. While that entry is unread, later changes to the same list SHALL add to its count and its names ("Anna and Ben", "Anna and 2 others") and move it to the top, instead of adding entries. Once it is read, the next change SHALL start a new entry. Opening the entry SHALL open the list, or the task when only one task changed.

#### Scenario: Several changes, one entry
- **WHEN** Ben adds two tasks to Groceries and Carla completes a third while Ana has not opened the bell
- **THEN** Ana's bell has one unread entry reading "Ben and Carla changed 3 tasks in Groceries"

#### Scenario: After reading
- **WHEN** Ana reads that entry and Ben then adds another task
- **THEN** a new unread entry reads "Ben changed a task in Groceries"

#### Scenario: Open the list
- **WHEN** Ana opens the entry about 3 tasks
- **THEN** Groceries opens
