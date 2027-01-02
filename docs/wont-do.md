---
title: Won't do
summary: Close a task you decided not to do, without counting it as done.
audience: user
section: Guides
specs: [task-management]
screens: []
order: 19
---
# Won't do

<picture><source srcset="images/wont-do-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/wont-do-light.webp" alt="The Work project with a task's menu open on Won't do, just under Complete."></picture>

Some tasks stop mattering. **Won't do** closes one without pretending it was done.

## Close a task

Pick **Won't do** in the task's **⋯** menu, or in the bar when several tasks are selected, or press <kbd>w</kbd> on the selected task, the ticked tasks or a task's page. The task closes together with its open subtasks.

It goes among the [completed tasks](completed-in-projects.md), drawn faint with a dash instead of a tick, and it is not struck through. It does not count in **Done today** or Statistics. **Reopen** in the same menu, a click on the dash, or <kbd>w</kbd> again brings it back as an open task.

On a [repeating task](recurrence.md), **Won't do** skips the current occurrence and the task moves to its next date.

## In other apps

- **Obsidian and the Markdown vault:** a Won't do task is a `- [-]` line with the Tasks plugin's `❌` date, and a `- [-]` line you write is read as Won't do. See [Markdown vault](vault.md).
- **CalDAV:** it is `STATUS:CANCELLED`, both ways. See [CalDAV](caldav.md).
- **Assistants:** `complete_tasks` with `wont_do` closes tasks this way. See [MCP](mcp.md).
