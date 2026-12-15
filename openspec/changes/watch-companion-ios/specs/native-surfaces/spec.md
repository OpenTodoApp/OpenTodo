## ADDED Requirements

### Requirement: Today on Apple Watch
The iOS app SHALL offer an Apple Watch companion that shows today's tasks from the phone's `today` view, completes a task with a tap and haptics, and adds a task from dictation or the keyboard, parsed as quick add parses a line. The watch SHALL reach the account only through the phone app: it never syncs, never calls the server and never holds the account key. While the phone's account is locked the watch SHALL show counts only, with no titles. A complication SHALL show the next task and today's count from the same data.

#### Scenario: Complete from the wrist
- **WHEN** the person taps a task's circle on the watch
- **THEN** the row shows done at once, the task completes on the phone, and it stays done after the next update

#### Scenario: A locked account
- **WHEN** the phone's encrypted account is locked
- **THEN** the watch and its complication show today's count without any task title
