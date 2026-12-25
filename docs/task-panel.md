---
title: The task page
summary: "A task's page: the breadcrumb, the next and previous task, the title and menu, the notes, the facts, what a viewer can do, going back, and the side panel beside the list."
audience: user
section: Guides
specs: [task-management, entity-pickers, web-app]
screens: [task-panel]
order: 11
---
# The task page

<picture><source srcset="images/task-detail-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/task-detail-light.webp" alt="A task open as its page: the breadcrumb and 2 / 5 at the top, the title, the notes and the subtasks on the left, and its facts on the right under Schedule, Details, Labels and Project."></picture>

On desktop, click to select. Click the selected title, press <kbd>F2</kbd> or choose the row's **Edit** to edit; with [**Click a task to: Open details**](settings-app.md#tasks) a click opens the task instead. <kbd>Enter</kbd> or the row menu's **Open details** opens it. Double-click opens the page. On touch, a tap opens. A short left swipe edits the title; a tap outside saves. A full swipe opens **Schedule**.

## Moving around

The top of the page names the list you came from (click it to go back), the task's project and every parent, and its place in that list. Extra parents are under **…**. Press <kbd>u</kbd> for the parent, <kbd>j</kbd> or <kbd>k</kbd> for the next or previous task of that list, and <kbd>Esc</kbd> or **×** (on a phone, **Back**) to go back to the list, with the task selected where it was. Opened from a reminder or the search bar, it goes back to the task's own list. A subtask opened from its parent's page steps through its siblings and goes back to the parent. From 1024 px wide, the Inbox and **Process the Inbox** keep the task beside the list or the card instead.

## The top of the page

The **⋯** menu holds **Copy link**, **Version history**, **Time entries** and **Delete**. Under the breadcrumb are the task's **checkbox** and its **title** (edit it in place; a long title grows), then **Notes**: one quiet line until you click it, then an editor (see [Write notes](notes-and-subtasks.md#write-notes)). Last comes its [activity](comments-and-activity.md): changes and comments, oldest first.

## The facts

Beside the notes (above them on a narrow screen) are the facts the task has, in the words the list uses: when it is due, starts, has its deadline and reminder, how it repeats; its priority, estimate, assignee, what it waits for and where; its labels; and its project, section, parent task and where it came from. A fact without a value is not listed: **Add** under the facts offers it. **Add** also holds **Attach**. On a phone the facts are cards ending with **Add**. A completed task also lists when it was **Completed**.

Click a fact, or press <kbd>Enter</kbd> on it, to open its editor; <kbd>Esc</kbd> closes it. Every editor has **Clear** and **Close**; in **Estimate**, <kbd>↑</kbd> and <kbd>↓</kbd> step by 15 minutes. The **When** editor shows one part at a time (**Do on**, **Start**, **Deadline**, **Repeat**, **Reminders**), starting with the one you clicked; the part of the day (**Evening**), the time and its time zone are in **Do on**. Press <kbd>1</kbd> to <kbd>4</kbd> anywhere on the page for the priority. See [Dates and times](dates-and-times.md), [Deadlines and start dates](deadlines-and-start-dates.md) and [Assign tasks](sharing.md#assign-tasks).

## Viewers

A viewer of a shared project reads the facts as text, with the checkbox and **Delete** disabled, and can still comment.

## Open tasks beside the list

On a computer a task opens **In a side panel** beside the list by default: a panel with the task's facts, subtasks, attachments, notes and activity. Until you pick a task the list keeps the whole width. Under **Settings → Appearance → Task details** you can choose **As a page** instead, or **In a dialog** over the page. Once you choose **In a side panel** there yourself, every list keeps the panel:

- It follows the selection: click a task or move to it with <kbd>j</kbd> / <kbd>k</kbd>. Editing another row keeps it. <kbd>Enter</kbd> on the task shown opens its page.
- It never closes by itself. Its **×** or <kbd>Esc</kbd> inside it closes it; it stays closed until you click a task or press <kbd>Enter</kbd> on one.
- Resize it by its left edge: drag it, click it (widest, then back), or focus it and press ← or →. Each device keeps its own width.

Phones and narrow windows keep the page.
