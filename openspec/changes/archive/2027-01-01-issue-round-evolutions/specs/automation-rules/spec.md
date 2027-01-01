## ADDED Requirements

### Requirement: Close as Won't do from a rule
A rule's or a routine's Status change, and a board column's on-drop rule, SHALL offer Won't do (`"wont-do"`) beside Complete and Reopen. It SHALL close an open task as Won't do exactly as the app does (OpenSpec `wont-do`): completed and skipped, with its open subtasks unless the person keeps them open; on a repeating task it SHALL skip the current occurrence and keep the series open. It SHALL leave a closed task as it is. Reopen SHALL bring a task closed as Won't do back open and no longer skipped. The server and the device planners SHALL agree on the shared plan fixture.

#### Scenario: Mirror a closed issue
- **WHEN** a routine runs "When the label wontfix is added, change the task: Status Won't do" on an open task with an open subtask
- **THEN** both are closed as Won't do and listed apart in Completed, never counted as done

#### Scenario: A repeating task
- **WHEN** the same routine runs on a task that repeats every Monday
- **THEN** this Monday's occurrence is recorded as skipped and the task stays open, due next Monday
