# Proposal

## Why

A **Project** home-screen widget on Android whose project is chosen, and changed, from the widget itself (GitHub issue [#2458](https://github.com/OpenTodoApp/OpenTodo/issues/2458)). Today, Upcoming and Inbox show fixed lists; to see one project's tasks from the home screen a person has to open the app and go to the project. The issue asks for a project selector at the top of the widget, with each widget keeping its own project. It is one part of the broader [#2149](https://github.com/OpenTodoApp/OpenTodo/issues/2149) (one widget whose view and look are customizable), which this change does not attempt.

## What Changes

- The web app publishes, with the other widgets' data, the **projects** the sidebar shows (not archived, not trashed) in its order, at most 50, each with its name, its count of open tasks and its first 20 open tasks in the project's order, each subtask after its parent (title, priority, due date and time, deadline, subtasks done of all). Locked: each project's count only, without names or rows.
- A new **Project** widget on Android, a list like the Inbox widget's: the project's name at the top, its count, quick add, the update time, the tasks with their completion circles, a tap on a task opening it, and "+ N more" opening the project in the app.
- **Choosing the project.** Adding the widget asks which project it shows. A tap on the project's name at the top of the widget opens the same short list of projects over the home screen, without opening the app, and switches that widget to the one picked. Each Project widget keeps its own project.

Out of scope: the rest of [#2149](https://github.com/OpenTodoApp/OpenTodo/issues/2149) (opacity, font size, details switches, one widget for any view); the project's sections as headings in the widget; filters and labels; an iPhone Project widget (its configuration goes through App Intents, a separate change). No ROADMAP.md item; it follows the shipped widget changes (`android-widget-list`, `inbox-widget`, `widget-rows-like-app`). Nothing is **BREAKING**: the new `projects` field is additive, and a shell that does not read it ignores it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: a new "Project widget" requirement beside the Inbox widget, for the Android shell.

## Impact

- Web: `shellProjects` and the `projects` field in `lib/shellPublish.ts` and `lib/shell.ts`; the shared bridge fixtures `widget.json` and `widget-locked.json` (also read by the iOS tests, which ignore the new field).
- Android: `ProjectWidget`, `ProjectListService`, `ProjectPickActivity`, `WidgetModel.Project`, the widget's chosen project in the app's private storage, a layout, a provider file, a drawable, strings in every locale and the manifest entries.
- Docs: the Android app's Widgets section.
