---
title: Process the Inbox
summary: The Inbox with the selected task beside it, then Process to decide each task with one key, today, schedule, move, delegate, label, Someday, complete or trash, with Undo and offline.
audience: user
section: Guides
specs: [inbox-triage, web-app, task-list-presentation]
screens: [inbox/triage]
order: 22
---
# Process the Inbox

<picture><source srcset="images/triage-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/triage-light.webp" alt="Process the Inbox: one task card, Renew passport, with buttons for Today, Schedule, Move, Delegate, Labels, Someday, Complete, Trash, Skip and Back, each with its key."></picture>

When the Inbox has piled up, select **Process** in its header (or press <kbd>P</kbd> there, <kbd>g</kbd> <kbd>p</kbd> anywhere) and decide each task in turn. One task is shown at a time with its notes, date and labels, and "4 of 17" tells you how far you are.

## The Inbox beside its tasks

From 1024 px, click or use <kbd>j</kbd> and <kbd>k</kbd> to select a task and show its details beside the Inbox. Click its title again or press <kbd>F2</kbd> to edit in the list. <kbd>a</kbd> adds a subtask, <kbd>Enter</kbd> opens details as a page, and <kbd>Esc</kbd> clears selection. From 1440 px the panel also appears with no selection. Rows show their source and age, such as "From email · 3 d ago". The header shows the number left to sort, subtasks included.

## Decide each task

| Key | Decision |
| --- | --- |
| <kbd>t</kbd> | Due today |
| <kbd>s</kbd> | Schedule: pick a day (see below), or type a date (`fri`, `3/11`) and press <kbd>Enter</kbd> |
| <kbd>m</kbd> | Move to a project |
| <kbd>a</kbd> | Delegate: move it into a shared project and assign it to someone there, in one step |
| <kbd>l</kbd> | Labels. This one doesn't move on, so you can add a label and then decide |
| <kbd>y</kbd> | Park it in [Someday](built-in-views.md#park-ideas-in-someday) |
| <kbd>c</kbd> | Complete |
| <kbd>Delete</kbd> | Move to the Trash |
| <kbd>j</kbd> or <kbd>Space</kbd> | Skip it for now |
| <kbd>k</kbd> | Back to the previous task |
| <kbd>Enter</kbd> | Open the task's panel to edit anything else; <kbd>Esc</kbd> comes back |
| <kbd>Tab</kbd> | Edit the title. The decision keys wait; <kbd>Tab</kbd>, <kbd>Enter</kbd> or a click away saves, and <kbd>Esc</kbd> puts the old title back |

Every decision moves on to the next task and shows **Undo**. The buttons do the same. Delegating needs a project you share with someone; until you have one, the button says so. A task you date, move or park has a place, so it leaves the Inbox ([where planned tasks go](today-and-upcoming.md#where-planned-tasks-go)).

## Schedule

<kbd>s</kbd> opens a sheet with the same choices as the panel's **Do on**: **Today**, **Tomorrow**, **This weekend** and **Next week**, each with its date, a field that shows what it understood before you press <kbd>Enter</kbd>, and a calendar. When the task has a deadline, choices counted back from it come first, on number keys: <kbd>1</kbd> **On the deadline**, <kbd>2</kbd> **1 day before**, <kbd>3</kbd> **3 days before**, <kbd>4</kbd> **1 week before**, <kbd>5</kbd> **2 weeks before**, <kbd>6</kbd> **1 month before**. A choice that would fall before today isn't offered, and the deadline is marked in the calendar. <kbd>Esc</kbd> closes the sheet without a change.

## On a phone

The decisions are a bar at the bottom: **Today**, **Schedule**, **Move**, **Complete** and **More** (Delegate, Labels, Someday, Open, Trash), then **Back** and **Skip**. Swipe the card right to complete, left to schedule. There is no add button here.

## The queue

The queue is the Inbox in its order when you start. Tasks you decide stay counted, so "4 of 17" doesn't jump; tasks captured meanwhile, on any device, join the end; a task someone moves out of the Inbox elsewhere drops out, and the mode tells you. When nothing is left you see **Inbox zero** and the way back.

<kbd>Esc</kbd> returns to the Inbox with the task you were on selected. It all works offline, like any edit, and with Vim keybindings on, <kbd>x</kbd>, <kbd>dd</kbd>, `:triage` and `:q` work too.
