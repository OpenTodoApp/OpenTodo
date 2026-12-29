---
title: Today and Upcoming
summary: How Today orders earlier, started, evening and blocked tasks, how deadlines and start dates bring tasks in, and how Upcoming lays out the days ahead.
audience: user
section: Guides
specs: [web-app, task-list-presentation]
screens: [today#plan-your-day-with-today, upcoming#plan-your-week-with-upcoming]
order: 22
---
# Today and Upcoming

<picture><source srcset="images/today-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/today-light.webp" alt="The Today view with an Earlier group above today's tasks."></picture>

Today (<kbd>g</kbd> <kbd>t</kbd>) and Upcoming (<kbd>g</kbd> <kbd>u</kbd>) are the views most people live in; the others are in [The built-in views](built-in-views.md).

## Plan your day with Today

Today sits under its [briefing](briefing.md). A task you add here with [quick add](quick-add.md) is due today. Tasks planned for an earlier day sit in **Earlier** at the top. **Move all to today** and **Reschedule…** in its header move the whole group at once, with Undo. Below are today's tasks, sorted by time; a timed task shows only its time.

A task whose [deadline](tasks-and-projects.md#deadlines) is today shows up in Today even without a due date or when planned for later; past its deadline and not planned for today, it sits under **Earlier**.

A task whose start date has come shows up in Today too, with a **Started** chip, and stays until you complete it, give it a date or defer it again. Deferred and parked tasks stay out of Today, unless their due date or deadline has come: a hard date always wins. **This Evening** tasks get their own group below the day's tasks; [day parts](day-parts.md) add Morning and Afternoon.

Tasks [waiting for another task](tasks-and-projects.md#wait-for-another-task) gather in a **Blocked** group at the end; select the heading to open it. They move up once the task they wait for is done.

To push a task to later, open it and change **Due**, or press <kbd>s</kbd> to place it on the Day calendar.

Your appointments can show on Today and on each Upcoming day: [Calendar events in Today](calendar-events-in-today.md). Too many tasks? Set a [Today limit](today-limit.md).

A task assigned to someone else stays in its project and [Waiting](method/place.md#waiting), not here.

At the end of the list, **Close the day** walks you through the evening ritual ([Close the day](method/rhythms.md#close-the-day)); afterwards it reads **Day closed** with the time.

## Plan your week with Upcoming

A task you add here with [quick add](quick-add.md) is due tomorrow unless you type a date. Upcoming lists everything that has a date after today, under headings like **Tomorrow** and the weekday names.

<picture><source srcset="images/upcoming-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/upcoming-light.webp" alt="The Upcoming view with tasks grouped under Tomorrow and the following weekdays."></picture>

A task with only a deadline is listed under its deadline day, after that day's tasks; one with both dates under its due date, with the deadline countdown on its row. Deferred tasks are listed under their due date, or without a project and due date, under their start day; parked ones are left out.

Drag a task under another day to move it there; its time stays. On a touch screen, hold it first.

After the first three days with tasks, each day is one bar with its count and first titles: click it or press <kbd>Enter</kbd> to open it, or drop a task on it. **Display options → Later days → In full** lists every day.

One list for both: [Start with Today](upcoming-with-today.md).

## Where planned tasks go

The Inbox holds tasks with no project and no plan. A due date, a start date or Someday takes a task out; clear it and the task comes back. Subtasks leave with their parent. A deadline alone doesn't. Planned tasks without a project are in Today or Upcoming, and Filter with `no project` lists them all.

Date a task while the Inbox is open and its row stays, dimmed, until you leave, to give it a project. It no longer counts as one to sort; the toast says where it went, with **Open** and **Undo**.

Switch to **Week** to see timed tasks as blocks on a grid ([Time blocking](time-blocking.md)).

Subtasks show up on their own, with their parent's name, unless you [nest them](arrange-built-in-views.md).
