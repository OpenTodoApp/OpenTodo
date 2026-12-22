---
title: Arrange Today, Upcoming and the Inbox
summary: Group Today by project, deadline, priority or label, order Today, Upcoming's days or the Inbox your way, nest subtasks on Anytime, Someday and Assigned to me too, and Reset.
audience: user
section: Guides
specs: [builtin-view-options, list-display-options]
order: 22
---
# Arrange Today, Upcoming and the Inbox

<picture><source srcset="images/today-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/today-light.webp" alt="The Today view with an Earlier group above today's tasks."></picture>

**Display options**, the sliders button in the header (bottom bar on phones), arrange the list without changing its tasks or counts. [Projects and labels](group-and-order.md) use that panel; **Anytime**, **Someday** and **Assigned to me** offer only **Nest subtasks** and **Reset** there, keeping fixed grouping and orders.

## What each view offers

| View | Group by | Order by | Nest subtasks |
| --- | --- | --- | --- |
| **Today** | **Time of day**, Project, Deadline, Priority, Label, Assignee or None | **Due date**, Priority, Created, Deadline, Title, Manual order or a number or date [custom field](custom-fields.md) | Off |
| **Upcoming** | One group per day | Per day, as in Today | Off |
| **Inbox** | **[Section](sections-and-boards.md#ideas-for-sections)**, None, Due date, Deadline, Priority or Label | **Manual order**, Priority, Due date, Created, Deadline, Title or [Urgency](urgency-order.md) | Always under their parent |

Bold is the default. Each has **Rows** and, under **More options**, the direction; Today adds [**Completed tasks**](today-limit.md#done-today) and **Also show**, a [saved view](saved-views.md) listed under your focus, counted in your day.

By **Project**, headers show project icons; by **Deadline**, Today names passed ones **Deadline passed**.

## What stays in place

- **Today:** grouping applies to today's own tasks. **Earlier** stays first with **Move all to today** and **Reschedule…**. **Blocked**, **Waiting for a slot** and **Done today** stay last. Grouping preserves [slots](today-limit.md) and shows the [part of the day](day-parts.md) outside Time of day.
- **Upcoming:** drag onto another day to reschedule. With [Start with Today](upcoming-with-today.md), Upcoming's options apply from Tomorrow on.
- **Inbox:** grouping and order apply to top-level tasks. Drag or <kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd> switches to **Manual order**. **Process** keeps that order.

## Arrange your day by hand

Today and Upcoming share one **Manual order**: arrange tomorrow in Upcoming, Today keeps it. Drag a task between rows, press <kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd> (with <kbd>Shift</kbd>, to either end) or use **Move up** and **Move down** in its menu. It moves within its group or day; the first move switches to **Manual order**. Earlier and Blocked keep theirs.

Dropped at a line in another day or [part of the day](day-parts.md), a task takes it too, keeping its time, with **Undo**. A date edited elsewhere keeps its place. With day parts on, **Due date** lists a day as Time of day does.

## Nest subtasks

With **Nest subtasks** on, Today and Upcoming nest tasks with their parent in the same group; so do Anytime, Someday and Assigned to me within a project group. Use the fold arrow or <kbd>←</kbd> and <kbd>→</kbd>. A child whose parent is elsewhere keeps its row and names it.

Today's tree also shows open undated and future direct subtasks as context, outside counts, slots and selection.

## Move tasks between project groups

In Today grouped by **Project**, a line in another project moves it there; a group heading moves it and keeps the sort. With **Nest subtasks** on, drop onto an editable task to nest, or sideways to choose depth. Dates stay.

Drag a contextual subtask onto another Today task to change its parent, or choose **Make top-level for today**; both are in **Actions**, with **Undo**.

## Keys and Reset

<kbd>r</kbd> <kbd>g</kbd> and <kbd>r</kbd> <kbd>o</kbd> with a letter, and <kbd>r</kbd> <kbd>r</kbd> to reverse, set the same options [from the keyboard](keyboard.md#group-and-order); <kbd>r</kbd> <kbd>g</kbd> <kbd>t</kbd> is Time of day on Today.

**Reset** at the foot of the panel puts that view back; other views keep theirs. Choices sync to your other devices, offline too. For other tasks, use a [saved view](saved-views.md).
