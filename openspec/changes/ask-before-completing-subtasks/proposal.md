# Ask before completing a task's open subtasks

## Why

GitHub issue #3253: completing a parent either completes every open subtask below it or keeps them all, set once in Settings. For a task such as a house cleaning with a subtask per room, which of the two is right differs from one time to the next, and a parent is sometimes ticked by mistake or with forgotten steps still open. One tap then completes a whole tree, and Undo only helps while it is noticed. #1835 sketched a confirmation as an optional enhancement; `keep-open-subtasks` chose one setting instead and left the dialog out of scope. This adds the question as a choice people opt into (design D0 answers the earlier decision). Nothing changes for anyone who does not choose it.

## What Changes

- A third value, `ask`, for the synced preference `user_prefs.complete_subtasks`. The default (empty, complete them) and `keep` are unchanged.
- Settings → General → Tasks: the switch "Complete subtasks with parent" becomes a choice of three: **Complete them** (default), **Keep them open**, **Ask each time**.
- With `ask`, every completion a person makes by hand in the web app, at any width, asks first when it would complete open subtasks: "Complete 3 open subtasks too?" with **Complete all**, **Only this task** and **Cancel**. That includes a selection (asked once), a card dropped on a column whose rule completes it, "Complete this occurrence" when it ends the series, and Close the day. The focus starts on "Only this task", so Enter never completes a subtask. A task without open subtasks completes at once.
- A complete link (`/task/<id>?complete`) carries the question in the dialog it already shows, instead of opening a second one.
- Everywhere else, `ask` reads as the default and the subtasks are completed: a series that ends by itself, automation rules and routines, the agent tools, `ot done`, public links and task pages, notification and widget actions, the native screens of the phone apps, and every older client. **This means the question is only asked in the web app.** On a native screen or a widget of a phone, a tap on a parent still completes the whole tree, also for someone who chose "Ask each time" (design, open question 1).
- `GET /api/v1/me` gains `complete_subtasks` (`complete`, `keep` or `ask`), so an API client can ask the same question and write the answer with the `PATCH` per task it uses today. `keep_open_subtasks` stays as it is.

No new op, route, dependency or environment variable, and no change to the op log format. Older clients and servers already read `ask` as empty.

## Out of scope

- Asking in the native screens of the phone apps, in their notifications and widgets, or in `ot done`.
- A choice per task or per project, and remembering the last answer.
- Asking when a subtask is reopened, or when a task is deleted.
- A cascade on `PATCH /api/v1/tasks/{id}`: it keeps completing only the task it names.

ROADMAP.md: none (an improvement to subtasks).

## Capabilities

### Modified Capabilities

- `subtasks`: "Completing a parent" changes; "Asking before completing open subtasks", "The question is a dialog", "Completions that do not ask" and "API clients read the choice" are added.
- `web-app`: "A link that completes a task" changes: its dialog carries the question.
