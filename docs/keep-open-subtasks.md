---
title: Keep open subtasks
summary: Complete a task while a follow-up subtask stays open, out of your lists and counts but still in the task.
audience: user
section: Guides
specs: [subtasks]
screens: [settings/tasks]
order: 15
---
# Keep open subtasks

<picture><source srcset="images/keep-open-subtasks-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/keep-open-subtasks-light.webp" alt="Settings, General, Tasks with two switches: Complete subtasks with parent, turned on, and Complete parent after subtasks."></picture>

Completing a task completes its open subtasks too. To finish a task but keep a follow-up open, turn off **Complete subtasks with parent** in **Settings → Tasks → Completing tasks**. The choice belongs to your account, so your other devices follow once they sync.

With the switch off, completing a task completes only that task. Its open subtasks, and theirs, are **kept**:

- they leave your lists, Today, Upcoming, the calendar, filters and search,
- they're left out of counts, the app badge, the briefing and the weekly digest,
- their reminders wait, and AI assistants don't list them.

They stay in the completed task's **Subtasks**, with their state, where you can still open, edit, complete or delete them. Reopen the task and they're back everywhere, reminders included. **Undo** after completing reopens what the completion completed, either way.

Open subtasks of tasks completed earlier are kept the same way, for example when an older app or the API completed only the parent. Open that task to find them.

## Complete the parent with its last subtask

When you tick off the last open subtask, OpenTodo asks whether to complete the parent too. To have it done for you, turn on **Complete parent after subtasks** on the same card: the last subtask then completes its parent, and the parent's parent when that was its last, in one step that **Undo** takes back. Deleted subtasks don't count, and a repeating parent stays open. AI assistants follow the same choice; automations and public links don't.

See [Notes, subtasks and dependencies](notes-and-subtasks.md) for how subtasks work.
