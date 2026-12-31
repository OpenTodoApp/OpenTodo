# Design

## D1. Projects is the `list` view on `/projects`

The frame already draws a native list for every route whose `navigated` event says `list: true`. The Projects tab joins it when the shell lists the capability `projects-native` (an older shell keeps the web page). The view's `view` is `projects`; its sections are empty and four optional fields carry the screen: `projects` (`ShellProjectCard`: name, colour mark, count, done and total for the ring, next task, pinned, route, accessibility label, hold menu), `places` (`ShellListPlace`, only the features that are on), `create` (the words of New project's name dialog) and `projectMenu` (From a template…, Archived projects). The numbers come from the same functions the web cards use (`projectCards`, `summarizeProjects`), so the two never disagree. Archived projects stay a web page.

## D2. Writes are intents

The `project` intent (`ShellProjectIntent` `{action, id?, name?, on?}`) does what the web page does: `create` (createProject, answers the new project's route, which the shell opens), `favourite` (the sidebar's pin), `archive` (with the web's toast and Undo), `template` (the template dialog over the native screen) and `archived` (the archived projects page). A locked account answers `locked`, a gone project `not-found`. The task page's changes are `task` intents: the quick sheet's picks and choices, `complete`/`reopen` for the task and its subtasks, `notes` (plainEditUndoable, as the web page's plain field), `add-subtask` (createSubtask) and `page`, which opens a route of the web app (the web task page for the rows the native page does not draw).

## D3. The task page is a view of the web app

`task-page` (args `ShellTaskRef`) answers `ShellTaskPage`, built on the quick sheet's view so the two never disagree: the sheet's picks, Choose… and rows, plus Reminders and Repeat (values; tap opens the web page), Labels (the web labels picker), the subtasks with progress, notes and whether they are safe to edit as plain text (`notesNative`: false for fenced code, tables, images and HTML), counts of attachments and comments, and the menu (Duplicate, More options, Delete). A done task or a read-only project carries no changes. The view follows the task and its subtasks while the page is open. Open details in the quick sheet opens it once it has answered; otherwise the web page opens as before.

## D4. Contract version

Everything new is optional or a new name, under `x-since` 6; the contract `VERSION` moves to 6. A 1.34 shell never asks for the view nor lists the capability; a web app without them answers `invalid`, which the shell reads as "keep the web page".

## D5. No Mac before the Mac

The web half, fixtures and Swift are written without a Mac; the Swift is compiled, tested and looked at on a rented cloud Mac (no Apple keys on it), with the scripts in `mobile/ios/scripts/cloud-mac/`, which depend on no provider.

Data model: none. Image size and memory: none.
