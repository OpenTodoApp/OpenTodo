# Design: app-intents-engine

## Decisions

### D1. Every answer is the engine's

An intent starts or reuses the hidden run that `AddTaskIntent` uses, waits for the channel, and sends the request: `task` (`complete`, `reschedule`) with the task id, or the `find` query. The web app answers from its local store. Swift formats the answer for Siri and holds nothing.

### D2. Task entities by id

`TaskEntity` carries the id and title the `find` answer gave. Siri's disambiguation lists at most five matches. An entity whose task is gone answers "not found" and changes nothing.

### D3. Locked and signed out

A locked encrypted account or a signed-out app answers without opening a run's data: the intent says to unlock or sign in, and changes nothing.

### D4. Time limit

An answer that takes more than 8 s is reported as "will finish when OpenTodo opens"; a `task` intent is queued like a capture and filed on the next run.

## Risks / Trade-offs

- [A hidden run is slow on a cold device] → the 8 s limit and the queued fallback (D4).
