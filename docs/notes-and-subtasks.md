---
title: Notes, subtasks and dependencies
summary: Write formatted notes, break a task into subtasks and nest them, and make a task wait for another one with Blocked by.
audience: user
section: Guides
specs: [rich-text-editing, subtasks, task-dependencies]
screens: []
order: 14
---
# Notes, subtasks and dependencies

<picture><source srcset="images/task-detail-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/task-detail-light.webp" alt="A project list with the task panel open on the right, showing the task's title, its notes and its properties."></picture>

In the task panel, **Notes** sits under the title. Below the property lines are the **Subtasks** (**2 of 5**, **40%**) with their dates and labels, an **Add a subtask** line, any attachments (attach from **Add** or the **⋯** menu, or paste or drop files on the panel, see [Attachments](attachments.md)), and the **Comments**, **Activity** and **History** tabs. The comment box rests as one line at the bottom of the panel while Comments is shown and opens when you click it or press <kbd>Shift</kbd>+<kbd>C</kbd>.

## Write notes

The notes field formats as you type: `- ` starts a bullet list, `[ ] ` a checklist, `# ` a heading, and `/` opens a menu with tables, quotes, code, images and more (see [Format notes and comments](formatting.md)). Edits on two devices at once are both kept.

## Break a task into subtasks

To add a subtask:

- open the task and type in **Add subtask**,
- choose **Add subtask** in its menu,
- select the task in the list and press <kbd>a</kbd>, or
- type in the **Add a subtask** line under a task's last subtask.

Subtasks appear indented under their parent, which shows a ring and its progress (**1/3**). You can nest subtasks; each level counts its own.

These lines understand [quick add](quick-add.md); a subtask keeps its parent's project.

To add several at once, paste a list (up to 100 lines) into the empty **Add subtask** line and confirm **Add 3 subtasks**. Markers such as `-` and `1.` are removed as in [quick add](quick-add.md#paste-a-list); the lines are not read for dates. One **Undo** removes them all.

To turn an existing task into a subtask, select it and press <kbd>Tab</kbd>: it moves under the task above it. <kbd>Shift</kbd>+<kbd>Tab</kbd> moves it back out. Or pick a **Parent task** in the panel. <kbd>←</kbd> and <kbd>→</kbd> fold and unfold subtasks.

Completing a parent completes its open subtasks too ([or keeps them](keep-open-subtasks.md)). Ticking the last open subtask asks whether to complete the parent too (<kbd>Enter</kbd> for yes). Completed subtasks fold into **3 completed**; **Show** lists them.

In a terminal: [`ot` subtasks](cli.md#subtasks).

## Wait for another task

Some tasks can't start until another is done: flights wait for confirmed dates. Open the task, choose **Add › Blocked by** (in a list: <kbd>b</kbd> or **Blocked by…** in its menu) and pick the tasks it waits for. The list offers open tasks you can link: the task itself, tasks that already wait for it and tasks shared differently are left out, so you can't make two tasks wait for each other. The tasks it already waits for are listed above the search: choose one to open it.

While at least one of those tasks is open, the task is **blocked**: its row is dimmed and shows a lock with the number it's waiting for, on boards too, and in Today it moves to a folded **Blocked** group at the end. As soon as the last one is completed (or deleted), the task is ready again, on every device. You can still open, edit and complete a blocked task; completing it doesn't touch the tasks it waited for. A repeating task keeps blocking until its series ends, and **Blocked by** says "repeats" next to it.

"blocks 2" on the **Who** line counts the open tasks waiting for this one; click it to see them and select one to open it. In a shared project, blockers are tasks of the same project, and the person a blocked task is assigned to gets a notification when it's ready to start. Filter for `blocked` or `unblocked` to list them (see [Labels and filters](labels-and-filters.md)).
