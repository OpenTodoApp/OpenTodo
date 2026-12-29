# Design

## D1: The importer applies the default reminder to other apps' files

`foreignPlan.resolve` adds `planner.defaultReminder` after the task's own reminders. It runs the shared rule (`defaultreminder.Plan`) as a create of the task with all its imported fields, with the source's reminders as the batch, the importing person's `user_prefs` row and the import's chosen time zone (the zone every imported reminder uses). So a task with a relative reminder from its source, a completed task or a habit gets none, exactly as in the app. The reminder id is the default reminder's own id (`defaultreminder.ID`, default-reminders D4), so the app's rule later sees it as the default and moves it with the kind of due (D5). Own exports (`profile_opentodo`) bring their reminders and are not touched. `TestWritersThatNeverApplyIt` drops the importer from its list.

The reminder is recorded among the job's created items, so undoing the import removes it.

## D2: No notification for a time already past

A default reminder whose `fire_at` lies before now is written with `dismissed_at` = now, as an imported reminder whose time has passed already is (data-import "Imported reminders"). Nothing is pushed for it; when the task gets a new date, the relative reminder follows the due and is live again. A future one is live and fires at its time. An import of many tasks due at the same future moment notifies as many times as the app would for the same tasks; that is the person's own default.

## D3: Default reminders for a past import

`POST /api/v1/import/jobs/{id}/reminders` (policy signed-in, demo-denied, under the `/api/v1/import` demo prefix) runs `Service.AddDefaultReminders`: for one of the caller's jobs that is done or failed, it reads the tasks the job created (`import_items`), and gives the default reminder to each that is live, open, not a habit, has a due date and has **no reminder row at all**, live or deleted. A deleted row means the person removed a reminder, or the source gave one; either way the task is left alone, which is how a reminder removed on purpose is told apart from one that never existed. Times are computed in the zone the import used, past ones dismissed (D2). It writes through the op log with the import's device, records the reminders as created items of the job (so undo removes them) and answers `{tasks: n}`. A second call finds a reminder on each of those tasks and adds none. Another person's job is 404, a running import or undo of the same person is 409 (the per-person lock), no session is 401.

Offline: the button needs the server, like every past-import action; the reminders reach devices by ordinary sync and converge as reminder ops (last writer wins per field).

## D4: The screen

Settings → Import → Past imports gains one secondary button, **Add reminders**, before **Undo** on a finished import that created tasks, shown only while a default reminder is set. It opens a confirmation (default tone) and, after it, one status line under that import says how many tasks got the reminder. No new screen, list chrome, shortcut or scroll region, so the interface budget of `docs/interface-guide.md` is unchanged; it follows the existing pattern of the row's Undo (button + ConfirmDialog), so no workbench proposal.

## Data model

No new entity or field. Reminders are ordinary `reminder` entities; `import_items` gains rows of kind `reminder` for an existing job.

## Size

No dependency; no effect on image size or memory.
