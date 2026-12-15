# Siri and Shortcuts that complete, reschedule and search

Step of the umbrella change `native-surfaces`, phase 7. It adds the App Intents that `apple-shortcuts` left out: those that act on existing tasks, answered by the web app's engine in a hidden run, as Siri captures are.

## Why

`apple-shortcuts` captures and reads today's list. People also ask Siri "what's due tomorrow", "mark call the plumber done" and "move it to Friday", and build Shortcuts that do the same. A web app cannot answer them; the engine in the app can, offline and on an encrypted account while it is unlocked.

## What Changes

- **Intents**: Complete task, Reschedule task (a date in words or a date), Find tasks (text, project, due), each with an `AppEntity` for a task and Siri phrases in the six languages.
- **The engine answers**: an intent is sent on the channel as a `task` intent or a new `find` query to a hidden run of the web app, which answers from its local data and writes through `mutate()`. No Swift code reads or writes task data.
- **A locked account** answers "unlock OpenTodo first" and changes nothing.

Not **BREAKING**. The channel gains a `find` query (additive); no op field, no server change, no new environment variable.

## Out of scope

- Android App Actions.
- Intents that create projects or labels, or edit a task's notes.

ROADMAP.md: "Native surfaces", phase 7.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: intents that act on existing tasks through the engine.

## Impact

- New: `mobile/ios/OpenTodo/Intents/` (`TaskEntity`, `CompleteTaskIntent`, `RescheduleTaskIntent`, `FindTasksIntent`); `web/src/app/surfaces/findQuery.ts` in the lazy channel chunk.
- Changed: the contract (`find` query and `ShellFoundTask`), `AppShortcuts.swift`.
