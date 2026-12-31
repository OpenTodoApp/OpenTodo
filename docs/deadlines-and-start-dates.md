---
title: Deadlines and start dates
summary: A deadline is the day a task must be done by; a start date defers it until it matters. Countdowns, Someday, This Evening and the keys for each.
audience: user
section: Guides
specs: [deadlines, start-dates]
screens: []
order: 13
---
# Deadlines and start dates

<picture><source srcset="images/today-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/today-light.webp" alt="The Today view: the sidebar with Inbox, Today, Upcoming and projects on the left, and today's tasks with an Overdue group on the right."></picture>

The due date is when you plan to work on a task. Two more say when it must be done and when it becomes relevant.

## Deadlines

A **deadline** is the day a task must be finished by, and the two are separate: you can plan a report for Tuesday that is due to your boss on Friday. Moving or clearing the due date never changes the deadline, and you may even plan a task after its deadline; the countdown then turns red.

A deadline shows a countdown by an hourglass: `3d`, `Today`, `2d over`, amber in the last week and red from the day on. Hover it for the full date, or turn on **Settings › Appearance › Show deadlines as dates**. It moves on at midnight, even offline.

On the [calendar](calendar-views.md#open-the-calendar), a deadline shows on its day with an amber diamond: a chip in the Day and Week strip under the day's name, a row at the end of a Month day, and a row at the end of a Plan column. When the task is planned on its deadline day, the diamond sits on the task instead. They never count toward the day's capacity.

Deadlines also bring tasks into [Today and Upcoming](views.md#plan-your-day-with-today) and can have a [reminder](reminders.md). [**Group by**](group-and-order.md) › **Deadline** sorts a list into *Earlier*, later days and *No deadline*. In the panel's **When** editor, **Deadline** offers **End of week**, **End of month**, **In 2 weeks**, a field and a calendar. In a list, <kbd>d</kbd> or a row's **Deadline…** sets it (`fri`, `2026-11-06`).

## When a task starts

**Start**, in the panel's **When** editor, says when a task becomes relevant:

- **No start date**, the default: the task is in your lists as usual. **Clear** in the editor brings a task back to it.
- **A start date** defers the task until that day: it disappears from Today, Anytime and the counts, and its project lists it under **Later** with a **Starts 21 Oct** chip (a [multi-day task](tasks-that-span-days.md) stays in its section). Subtasks follow, in Anytime too. Without a project it leaves the Inbox; undated, it is in Upcoming on its start day ([where planned tasks go](today-and-upcoming.md#where-planned-tasks-go)). On its start day it appears in Today with a **Started** chip and stays until you deal with it. It can't be after the due date.
- **A start time**, under the start date, keeps the task out of Today until then: **Starts 21 Oct 09:00**. Due that day, it still shows all day unless **Hide until start time** is on in Today's **Display options**; an overdue task always shows.
- **Someday** parks the task: it moves to the [Someday view](views.md#park-ideas-in-someday) and its project's Later group, and its due date is cleared (a repeating task stops repeating). Giving it a due date or a start date brings it back.

A due date or a deadline that has come always shows the task in Today, even if it is deferred or parked. See also [time sectors](time-sectors.md).

With **Multi-day** on, a task is drawn across the days from its start date to its due date: see [Tasks that span days](tasks-that-span-days.md).

**This Evening** (**Evening** in the same editor's [day row](day-parts.md#when-on-that-day), or **Add › This Evening**) moves a task due today into its own group below the day's tasks in Today, and shows a moon on its row elsewhere. With [day parts](day-parts.md) on, the row also offers **Morning** and **Afternoon**, and Today groups the day by them.

From the list: <kbd>n</kbd> parks a task or brings it back, <kbd>Shift</kbd>+<kbd>N</kbd> asks for its start date, and <kbd>Shift</kbd>+<kbd>E</kbd> toggles This Evening.
