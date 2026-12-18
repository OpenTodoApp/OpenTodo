---
title: A project on a timeline
summary: Show a project's tasks as bars from their start to their deadline, drag them to reschedule, and see which tasks wait for which.
audience: user
section: Guides
specs: [project-timeline]
screens: []
order: 31
---
# A project on a timeline

<picture><source srcset="images/project-list-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/project-list-light.webp" alt="A project's tasks with their dates, the starting point for its timeline."></picture>

Open the project's display button (it names the layout, such as **List**) and choose **Timeline** (or press <kbd>v</kbd> until it shows). Each open task is a row, in list order under its sections and with subtasks indented. Its bar, in the project's colour, runs from its start to its due date or deadline, whichever is later; a task with a single date gets a one-day bar, and the part before today is dimmed. A long bar carries the task's name; a short one is followed by its length, such as **1 day**. A thin mark shows the due day inside a longer bar and a diamond shows the deadline. A task whose deadline or due day has passed is late: its bar turns red and says how late it is, such as **2 days late**. A note that would cross the today line is moved just past it, and one at the end of the timeline sits before its bar. A green line marks today, under its date drawn on green. Tasks with no dates, or parked in Someday, wait under **Unscheduled** at the end.

- **Add a task** with the **+** on a section's heading: it goes into that section, and a date typed with it, such as `fri`, puts it on the timeline at once.
- **Drag a bar** to move all its dates by the same number of days. The due time stays the same.
- **Drag the left or right end** to set the start or the deadline. If the task has none yet, one is created.
- **Drag an unscheduled task** from its name onto a day to give it that due date.
- **Keyboard:** select a task with <kbd>j</kbd> and <kbd>k</kbd>, then <kbd>←</kbd> and <kbd>→</kbd> move its dates a day. <kbd>Shift</kbd>+<kbd>←</kbd> and <kbd>Shift</kbd>+<kbd>→</kbd> move its deadline, starting from the due date when it has none. <kbd>Enter</kbd> opens it.
- **On a touch screen:** tap a task's name or its bar to open it. To drag, press and hold the bar until it lifts, then move: the middle moves the task, and a finger's width at either end sets the start or the deadline. A swipe without holding scrolls the days.
- **Hold a dragged bar at the left or right edge** of the timeline and the days scroll under it, so it can reach a date that is not in view.
- **Days** and **Weeks**, in the display options, change the scale. **Earlier**, **Today** and **Later** on the timeline's top corner, or <kbd>[</kbd>, <kbd>t</kbd> and <kbd>]</kbd>, move the visible range.

When one task [waits for another](tasks-and-projects.md#wait-for-another-task) in the same project, an arrow joins them and the waiting task is dimmed until the other is done. Moving a task never moves the tasks that wait for it. Viewers of a shared project see the timeline but can't change dates.

On a phone each task's name sits on its own line above its bar, so the name reads in full and the dates get the whole width. The names stay in place while the dates scroll sideways. Tap a name to open the task; press and hold a bar, then move, to drag it.

Sections and the board layout of the same project are described in [Sections and boards](sections-and-boards.md).
