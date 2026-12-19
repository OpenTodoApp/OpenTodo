## ADDED Requirements

### Requirement: Siri completes, reschedules and finds tasks
The iOS app SHALL offer App Intents to complete a task, reschedule a task and find tasks, answered by the web app's engine from its local data in a hidden run and written through the operation log, so they work offline. No Swift code SHALL read or write task data. While an encrypted account is locked, or the app is signed out, an intent SHALL change nothing and say so.

#### Scenario: Complete by voice
- **WHEN** the person asks Siri to mark "Call the plumber" done and one task matches
- **THEN** the task completes through the engine, offline as well, and Siri confirms it

#### Scenario: Locked account
- **WHEN** the account is encrypted and locked and the person asks Siri to find tasks due tomorrow
- **THEN** Siri says to unlock OpenTodo first, and no task title is read out
