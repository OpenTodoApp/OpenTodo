---
title: Group and order a list
summary: Group a project's or a label's tasks by section, date, deadline, priority or label and order them by priority, date, deadline, title or urgency, kept for each project and label.
audience: user
section: Guides
specs: [list-display-options, custom-views, manual-ordering, task-list-presentation, project-organization]
screens: []
order: 18
---
# Group and order a list

<picture><source srcset="images/group-and-order-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/group-and-order-light.webp" alt="The Home renovation project grouped by priority, with the Display options panel open showing Group by Priority and Order by Manual order."></picture>

Project lists and label pages have **Display options**, the button at the right of the header. [Saved views](saved-views.md) use the same panel. Changes apply at once; <kbd>r</kbd> <kbd>g</kbd> or <kbd>r</kbd> <kbd>o</kbd> and a letter sets them [from the keyboard](keyboard.md#group-and-order).

## Group by

- In a project: **Section** (the default), **None**, **Due date**, **Deadline**, **Priority** or **Label**.
- On a label's page: **Project** (the default), **None**, **Due date**, **Deadline** or **Priority**.

Due date groups read *Earlier*, *Today*, *Tomorrow*, later dates and *No date*; [deadline](deadlines-and-start-dates.md#deadlines) groups end with *No deadline*. A task with several labels appears under the first in your label order. Section groups keep their headings, folding and **+** buttons.

**Include sub-projects** adds every sub-project's open tasks, each naming its project. With it on, **Group by** also offers **Project**: the project's own tasks first, then each sub-project in the sidebar's order.

## Order by

**Manual order** (the default, the order you drag), **Priority**, **Due date**, **Created**, **Deadline**, **Title** or **[Urgency](urgency-order.md)**. **More options** holds the direction; **Priority** starts *descending*, priority 1 first. Undated tasks come last, unless **More options → No date** puts them, and their group, at the top.

Number and Date fields also appear in **Order by**; same-named fields match across a label's projects, ignoring case. When types differ, numbers precede dates and text in either direction; direction reverses values within each type and missing values stay last. Other projects' text fields count too.

Subtasks stay under their parent, also in **Later**, where deferred and parked tasks go: by section, a folded line at the end of each section; otherwise one group at the end, before **Completed**.

A new task goes at the end of manual order, or at the top if **Add new tasks: At the top of the list** is set in Settings → Capture → Quick add (see [Where new tasks go](quick-add.md#where-new-tasks-go)). Other orders place it by value; the setting breaks ties.

## Kept for each project and label

The choice syncs to your devices. In a shared project it is yours only.

## Drag while another order is shown

Dragging a task between others in a project or on a label's page, or moving it with <kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd>, while another order is shown switches the page back to **Manual order**, then moves the task. The grouping stays. On a project's board, each column follows the project's order; the timeline keeps its own.

## Your own order on a label page or saved view

A label page and a [saved view](saved-views.md) keep their **own** manual order. Moving *Post office* above *Pharmacy* on the *errand* label does not move either task in its project. Read-only shared tasks can be ordered there too.

- Drag a task above or below another in its group (on a phone, press and hold, then move), or select it and press <kbd>Alt</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd>, or <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>↑</kbd> / <kbd>↓</kbd> for the top or bottom of its group. With Vim keys on, <kbd>Shift</kbd>+<kbd>J</kbd> / <kbd>K</kbd> work too.
- Without dragging: **Reorder** in the task's menu.
- By **Project**, drag between groups to move tasks. With **Nest subtasks** on, drop onto a row or drag sideways to choose depth.
- Each move shows **Order changed** with **Undo**; unmoved tasks keep project order.
- The order keeps up to 500 tasks per page, syncs and works offline; when two devices reorder offline, the last to sync wins.

Anytime, Someday and Assigned to me keep fixed grouping and orders, with [**Completed tasks**](completed-in-projects.md) and **Nest subtasks**; places keep fixed orders; Completed newest or oldest; Today, Upcoming and the Inbox have [options](arrange-built-in-views.md); **New view** offers Manual order once saved.
