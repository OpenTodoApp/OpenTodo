# Proposal

## Why

An **Inbox** home-screen widget (GitHub issue [#2147](https://github.com/OpenTodoApp/OpenTodo/issues/2147)). People who capture everything into the Inbox, often without a date, have no widget that shows those tasks: Today and Upcoming list only dated tasks, and Calendar and Completed show counts. The issue was asked for on Android and, by the same people, on iPhone.

## What Changes

- The web app publishes the **Inbox list** with the other widgets' data: the current workspace's Inbox (open tasks without a project or a schedule, and no placed parent), in the order the Inbox's Display options choose, each subtask after its parent, at most 50, with title and priority; the count of the whole list. Locked: the count only.
- A new **Inbox** widget on Android, a list like Upcoming's without headings: the count, quick add, the update time, tasks with their completion circle, a tap on a task opening it, the header opening the Inbox.
- A new **Inbox** widget on iPhone, beside Today and Completed: up to five tasks with their circles (iOS 17), a tap on a task opening it, a tap elsewhere opening the Inbox.

Out of scope: the customizable widgets of [#2149](https://github.com/OpenTodoApp/OpenTodo/issues/2149) (one widget whose view is chosen, opacity, font size, details); grouping the widget by the Inbox's Group by; showing a task's subtasks indented. No ROADMAP.md item; it follows the shipped widget changes (`android-widget-list`, `completed-widget`, `ios-widget-complete`). Nothing is **BREAKING**: the new `inbox` field is additive, and a shell that does not read it ignores it.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: a new "Inbox widget" requirement beside the Today and Completed widgets, for both shells.

## Impact

- Web: `shellInbox` and the `inbox` field in `lib/shellPublish.ts` and `lib/shell.ts`; the shared bridge fixtures `widget.json` and `widget-locked.json` (also read by the iOS tests).
- Android: `InboxWidget`, `InboxListService`, `WidgetModel.Inbox`, a layout, a provider file, strings in every locale and the manifest entries.
- iOS: `WidgetPublication.Inbox`, `InboxWidget`, the `opentodo://inbox` route and three catalog strings.
