# Design: app-intents-engine

## Decisions

### D1. Every answer is the engine's

An intent starts or reuses the hidden run that `AddTaskIntent` uses, waits for the channel, and sends the request: `task` (`complete`, `reschedule`) with the task id, or the `find` query. The web app answers from its local store. Swift formats the answer for Siri and holds nothing.

### D2. Task entities by id

`TaskEntity` carries the id and title the `find` answer gave. Siri's disambiguation lists at most five matches. An entity whose task is gone answers "not found" and changes nothing.

### D3. Locked and signed out

A locked encrypted account or a signed-out app answers without opening a run's data: the intent says to unlock or sign in, and changes nothing.

### D4. Time limit

An answer that takes more than 8 s, from the start of the run to the web app's answer, is reported as "OpenTodo didn't answer, open it and try again", and the intent changes nothing. A queue that files a late `task` intent on the next run would leave Siri saying a task was done before it was; the run stays loaded for five minutes, so the second try is answered at once.

## Risks / Trade-offs

- [A hidden run is slow on a cold device] → the 8 s limit, and the run kept for five minutes (D4).
