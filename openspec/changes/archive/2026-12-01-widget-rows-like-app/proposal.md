# Proposal

## Why

Richer widgets (GitHub issue [#2149](https://github.com/OpenTodoApp/OpenTodo/issues/2149), labelled `next`). The widgets' rows do not look like the app's: on Android the circle is grey whatever the priority, and neither shell shows a task's deadline or its subtasks, so a P1 task with a deadline tomorrow looks like any other. A commenter adds that the rows are tall: a 4x2 Android widget shows two tasks where other apps show four at the same font size.

The issue asks for two things: rows like the app's, and a per-widget customize screen. This change is the first slice, the rows; the customize screen is slice 2 (design, Later).

## What Changes

- The web app publishes two more details per widget row, each only when set and only while the account is readable: the task's **deadline** (`YYYY-MM-DD`) and its **subtasks** done of all. It also says when the account shows deadlines as dates (`deadlineDates`).
- **Android** (Today, Upcoming, Inbox): each row has a circle in its priority's colour, the app's priority ring (P1 and P2 filled, P4 neutral), the title on one line, and a muted line with the time, the deadline countdown (in the overdue colour once late), the subtasks done of all and the project. Rows are 40 dp high instead of 48 dp, with one-line titles, so a 4x2 widget fits more tasks.
- **iPhone** (Today, Inbox): the same circle (a mark only below iOS 17 or when the web app cannot complete), and the deadline and subtasks on the row's line, closer together.
- Each row's accessible name says the priority and the deadline in words.
- Calendar and Completed show counts, not task rows, and do not change.

Out of scope: the customize screen of #2149 (background opacity, the update time, details on or off, completed tasks, font size, one widget whose view is chosen), and a row-height setting. No ROADMAP.md item; it follows the shipped widget changes (`android-widget-list`, `ios-widget-complete`, `inbox-widget`). Nothing is **BREAKING**: the new fields are additive, a shell that does not read them ignores them, and a newer shell with an older web app draws rows without details.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `native-shells`: a new "Widget rows like the app's" requirement beside the widget requirements, for both shells.

## Impact

- Web: `widgetDetails` and the `progress` argument of `shellWidget`, `shellUpcoming` and `shellInbox` in `lib/shellPublish.ts`; `ShellWidgetDetails` and `deadlineDates` in `lib/shell.ts`; the shared bridge fixtures `widget.json`, `widget-locked.json`, `widget-signed-out.json` and `widget-completed*.json` (also read by the iOS tests); a token test pinning the native priority colours.
- Android: `WidgetModel.Row` details, `WidgetRows.row`, the row layout, three priority circles and two marks, colours `priority_1` to `priority_3` (day and night), five strings in every locale.
- iOS: `WidgetPublication.Task` details, the logical today, `TaskRows`, `PriorityCircle`, five catalog strings.
