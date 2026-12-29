# Proposal

## Why

Issue #3970: tasks imported from Todoist with a due date get no reminder, although the person set a default reminder ("Tasks with a date", "Tasks with a time"). The default reminder applies to every task that gets a due date in the app, through the API, the CLI and agents, but the importer was left out on purpose (default-reminders D6), for fear of a burst of notifications. For someone moving from another app that is the wrong way round: their whole list arrives at once, dated, and none of it reminds them. They also ask that the tasks they already imported get the reminder without importing again.

## What Changes

- **Imported tasks get the default reminder.** A task created from another app's file (Todoist, TickTick, Things and the other foreign formats) that has a due date gets the person's default reminder, by the same rule as a task given a date in the app: none when its source gave it a relative reminder, when it is completed, or when it is a habit. An OpenTodo export brings its own reminders and gets none.
- **No burst.** A default reminder whose time has already passed (an overdue task) is created dismissed, so the import sends no notification for it; it comes back to life when the task gets a new date, like every relative reminder.
- **Past imports can get them too.** Each finished import under Settings → Import → Past imports has an **Add reminders** button, shown while a default reminder is set. It gives the default reminder to the tasks that import created that are open, dated and have never had a reminder: a task whose reminder the person deleted, or whose source gave it one, is left alone. Past times are added dismissed. Running it again adds none, and undoing the import removes them with its tasks.

Not **BREAKING**. No new op field, setting or environment variable. One new route, `POST /api/v1/import/jobs/{id}/reminders`, signed-in and refused on the public demo like the other import writes.

## Out of scope

- An import option to skip the default reminder for one import: the person can clear the default before importing. Nobody has asked for it.
- Adding default reminders to tasks that did not come from an import.
- Other writers that do not apply the rule (CalDAV, calendar sync, issue import, the vault, automation rules, email capture) keep their behaviour.

ROADMAP item advanced: none (bug fix on `data-import` and `reminders`).

## Capabilities

### Modified Capabilities

- `data-import`: "Default reminders on imported tasks" and "Default reminders for a past import" (ADDED).
- `reminders`: "Default reminders through the API, the CLI and agents" (MODIFIED: the importer applies the rule to other apps' files).

## Impact

- **Server:** `internal/importer` (`default_reminder.go`, `plan_foreign.go`, `service.go` `AddDefaultReminders`), `internal/httpapi` (route, handler, surface and OpenAPI), `internal/defaultreminder` test of the writers that never apply it.
- **Web:** `ImportScreen.tsx` (button, confirmation, result line), `api.ts`, catalogs.
- **Docs:** `docs/api.md`, `docs/import.md`, `docs/reminders.md`.
- **Data model, iOS, Android:** none.
