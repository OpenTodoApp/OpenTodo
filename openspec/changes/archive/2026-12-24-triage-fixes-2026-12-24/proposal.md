# Proposal

## Why

The triage of 24 December found small bugs and one small enhancement in issues opened since the last round:

- #3564: completing an overdue habit as a task (its row's check, the panel, `x`) records the day it fell behind on, so today reads missed.
- #3509: on a habit's page, picking the already checked Done on a past day writes it again ("Day changed") instead of clearing it.
- #3562: a routine's Change tasks step cannot be set to move tasks to the Trash in the editor, though the engine, the docs and assistants can.
- #3532: a subtask dropped right after a completed subtask can land above it.
- #3548: Upcoming's day headings name no year, so dates in later years read like this year's.
- #3536: `search_tasks` always returns descriptions, which fills an assistant's context.
- #3527: on Android with Native screens, a share into the app shows the native Inbox over the capture screen and takes no touch.
- #3543: on a server with a private name (`https://todo.internal`), Apple refuses every web push (403 BadJwtToken) because the VAPID contact is that name.
- #3553 (its bug part): Open in maps does nothing on an iPhone, which has no `geo:` handler.

## What Changes

- An overdue habit completed from a list, the panel or a key is checked in for today, as its check button does.
- Picking a past day's current state again clears the day.
- The Change tasks step offers **Move to the Trash**; such a step is stored as a step, not as an old rule.
- A dropped subtask is placed among its siblings with the completed ones included.
- A date group heading outside the current year names the year.
- `search_tasks` takes an optional `include_descriptions` (default true).
- On Android the capture screen of a share is not a framed page: the native frame and a launch's native list step aside.
- Web push sends the project's address as its VAPID contact when the origin is a private name.
- Open in maps opens Apple Maps on an iPhone or iPad.

Out of scope: REST, CalDAV and MCP completion of an overdue habit (they complete like any recurring task, "Integrations complete a habit like any task"); energy in the Change tasks editor; the iOS share path (no report); a choice of maps provider (#3553's feature part); a setting for the VAPID contact. No op field, route, setting, environment variable or dependency.

Roadmap: none; GitHub issues #3564 #3509 #3562 #3532 #3548 #3536 #3527 #3543 #3553.

## Capabilities

### Modified Capabilities

- `habits`, `manual-ordering`, `routines`, `date-time-preferences`, `mcp-server`, `share-capture`, `reminders`, `task-locations`.

## Impact

- `web/src/lib/habitActions.ts`, `undoActions.ts`, `ops.ts`, `app/habits/DayMenu.tsx`, `app/rules/RuleFields.tsx`, `app/routines/words.tsx`, `lib/rules/draft.ts`, `lib/rules/summary.ts`, `lib/move.ts`, `lib/dates.ts`; `internal/agenttools`, `internal/push` (`subject.go`); `web/src/lib/locations.ts`; `mobile/android` (`MainActivity.kt`, `ShareMapper.kt`, `frame/Frame.kt`); tests and docs.
