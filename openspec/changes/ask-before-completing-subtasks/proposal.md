# Ask before completing a task's open subtasks

## Why

GitHub issue #3253: completing a parent either completes every open subtask below it or keeps them all, set once in Settings. For a task such as a house cleaning with a subtask per room, which of the two is right differs from one time to the next, and a parent is sometimes ticked by mistake or with forgotten steps still open. One tap then completes a whole tree, and Undo only helps while it is noticed. #1835 sketched a confirmation as an optional enhancement; `keep-open-subtasks` chose one setting instead. This adds the question as a choice people opt into. Nothing changes for anyone who does not.

## What Changes

- A third value, `ask`, for the synced preference `user_prefs.complete_subtasks`. The default (empty, complete them) and `keep` are unchanged.
- Settings → General → Tasks: the switch "Complete subtasks with parent" becomes a choice of three: **Complete them** (default), **Keep them open**, **Ask each time**.
- With `ask`, completing a task that has open subtasks in the web app asks "Complete 3 open subtasks too?" with **Complete all**, **Only this task** and **Cancel**. A selection is asked once. A task without open subtasks completes at once.
- Where nobody can be asked, `ask` reads as the default: notification and widget actions, native screens, Close the day, automation rules and routines, the agent tools, `ot done`, public links and task pages.
- `GET /api/v1/me` gains `complete_subtasks` (`complete`, `keep` or `ask`), so an API client can ask the same question. `keep_open_subtasks` stays as it is.

No new op, route, dependency or environment variable, and no change to the op log format. Older clients and servers already read `ask` as empty.

## Out of scope

- Asking in the native screens of the phone apps, in their notifications and widgets, or in `ot done`.
- A choice per task or per project, and remembering the last answer.
- Asking when a subtask is reopened, or when a task is deleted.

ROADMAP.md: none (an improvement to subtasks).

## Capabilities

### Modified Capabilities

- `subtasks`: "Completing a parent" changes; "Asking before completing open subtasks" is added.
