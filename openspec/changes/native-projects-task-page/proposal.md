# Proposal

## Why

On iPhone, with Native screens on, two places still feel like a web page inside the app: the Projects tab and the task page behind the quick sheet's Open details. Both are opened many times a day. pixari asked for them to be native (2026-12-30) and left the design choice to us; of three prototypes each (canvas "Progetti e pagina attività native", 2026-12-30) variant A was taken for both: the Projects tab keeps today's cards, drawn natively, and Open details in the quick sheet opens a native full task page.

## What Changes

- With Native screens on, on iPhone and iPad, the Projects tab is a native screen: one card per top-level project with the web card's numbers (done of total, or open tasks for an area) and its next task, a mark for a pinned project, the places whose feature is on (Notes, Habits, Calendar), a New project button that asks for a name, and a menu with From a template… and Archived projects. A card's hold menu pins or unpins the project and archives it.
- Open details in the quick sheet opens a native task page: the title, done circle, notes (plain Markdown, edited in place), When with the sheet's picks, Reminders and Repeat, Project, Priority and Labels, the subtasks with their circles and an add field, and rows for attachments, activity and all other details. Rows the native page does not draw open the web task page, as the page opens today.
- The web app computes both as channel data: the `list` view on `/projects` (gated by a new shell capability `projects-native`) and a new `task-page` view. Changes go through a new `project` intent and existing `task` intents (with new actions `notes`, `add-subtask` and `page`). No task semantics in Swift.
- A shell without the capability, a web app without the view, a locked account or a gone task: the screens stay as they are today.

Out of scope: Android (follow-up), editing a project, sharing, templates and archived projects (web), notes with drawings, tables, images or code (the page opens the web editor for them), reminders, repeat, location, custom fields, attachments, comments, history and time (web rows). No op field, route, setting, environment variable or dependency.

Roadmap: none (an enhancement of the native screens).

## Capabilities

### Modified Capabilities

- `native-surfaces`

## Impact

Contract `mobile/contract/schema/channel.json` (view `task-page`, intent `project`, `ShellProject*`, `ShellListPlace`, `ShellTask{Page,PageWords,Label,Subtask}`, optional `projects`, `places`, `create`, `projectMenu` on `ShellListView`, `notes` on `ShellTaskIntent`, `route` on `ShellIntentResult`), `shell.json` (`projects-native`), contract version 6 and the generated files; web `app/surfaces/projectsView.ts`, `projectsRoute.ts`, `projectIntent.ts`, `ListViewHost.tsx`, `taskPageView.ts`, `TaskPageHost.tsx`, `app/ShellChannelHost.tsx`, `lib/intents/tasks.ts`; iOS `Surfaces/List/ListScreen.swift`, `Surfaces/List/TaskSheet.swift`, `Frame/FrameController.swift`, `Bridge.swift`.
