## MODIFIED Requirements

### Requirement: Slots and the Waiting for a slot group
While the limit is on, Today SHALL show at most that many available tasks in its usual groups and order, and list the other available tasks in a folded **Waiting for a slot** group after Blocked, with its count and the hint that the next task comes in when one is finished. A task SHALL count toward the limit when it is an open task of Today that is available under the rule of OpenSpec change `project-flow-modes` (until it exists: not blocked); blocked tasks SHALL stay in Blocked and habits SHALL never take a slot. The slots SHALL be filled in this order: today's focus from the Daily check, the tasks let in with Take a slot in the order taken, then the other tasks by priority, P1 first, and within a priority the Earlier tasks oldest due first, then the others by creation time, oldest first, ties by id. A task's priority SHALL be read from its priority field; a missing or unknown value SHALL read as no priority (P4). The Waiting group SHALL list its tasks in that fill order. The slots SHALL be computed on the device from local rows with no write, SHALL follow synced changes live and SHALL work offline. A full Today SHALL never refuse a write. The page lead line SHALL show the slots in use and the limit ("3 of 5").

#### Scenario: Seven tasks, five slots
- **WHEN** the limit is 5 and Today has seven available tasks created in the order A to G, none in the focus, none overdue
- **THEN** A to E are listed in Today's usual groups and order, "Waiting for a slot · 2" is folded at the end, and opening it lists F then G

#### Scenario: A slot frees up
- **WHEN** the user completes C
- **THEN** F moves into Today and the Waiting group shows 1, with no operation written besides the completion

#### Scenario: New task on a full day
- **WHEN** Today is full of tasks without a priority and the user adds "Buy stamps today"
- **THEN** the task is created due today and listed last in Waiting for a slot, and no planned task leaves the slots

#### Scenario: P1 on a full day
- **WHEN** the limit is 5, A to E fill the slots, none with a priority, and the user adds "Call the bank !1 today"
- **THEN** Call the bank takes a slot, E moves to the top of Waiting for a slot, and nothing is written besides the new task

#### Scenario: Priority before Earlier
- **WHEN** the limit is 1 and Today has an overdue task without a priority and a P2 task due today
- **THEN** the P2 task takes the slot and the overdue task waits

#### Scenario: Focus first
- **WHEN** the limit is 3 and the Daily check's focus holds G
- **THEN** G takes a slot ahead of A, and A, B are the other two

#### Scenario: Blocked and sequential tasks do not count
- **WHEN** the limit is 3 and Today has two available tasks, one blocked task and the second task of a Sequential project
- **THEN** both available tasks are in Today, the blocked task is in Blocked, the sequential one is not listed as available, and one slot is free

#### Scenario: Limit off
- **WHEN** the user turns the limit off
- **THEN** Today lists every task as before and the Waiting group is gone
