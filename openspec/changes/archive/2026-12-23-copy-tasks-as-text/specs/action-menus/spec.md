## ADDED Requirements

### Requirement: Copy tasks as text
A task's row menu, for one task or a selection, SHALL offer **Copy as text**, which puts the tasks on the clipboard as plain text: one line per task, `- ` before its title, in the order of the selection, each task's open subtasks under it indented by two spaces per level, a ticked subtask whose ancestor is also ticked listed once under it, and "Untitled" for an empty title. A toast SHALL say that the task, or how many tasks, were copied. It SHALL read the tasks on the device, so it works offline, and SHALL write nothing, so there is nothing to sync or converge. Where the browser offers no Clipboard API (plain http), the older copy command SHALL be used, as other Copy buttons do.

#### Scenario: Copy a task with its subtasks
- **WHEN** the user right-clicks "Prepare the presentation", which has the open subtasks "Collect the figures" and "Write the summary", and chooses Copy as text
- **THEN** the clipboard holds three lines, the subtasks indented under it, and the toast says "Copied"
