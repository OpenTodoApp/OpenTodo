---
title: Notes and tasks
summary: Make a task from a note and keep the note, turn a note into a task and a task's note into a note, restore notes from the Trash.
audience: user
section: Guides
specs: [standalone-notes, notes-page, trash-and-history, rich-text-editing]
screens: []
order: 16
---
# Notes and tasks

<picture><source srcset="images/notes-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/notes-light.webp" alt="The Notes page: a search field, the Source, Project and Label filters, and five notes of tasks with their first line, project, labels and when they changed."></picture>

A note on the [Notes](notes.md) page can give you tasks and stay, become a task, and a task's note can become a note of its own.

## Making a task from a note

**Make task**, in a note's menu, among the Stream's row actions, or <kbd>T</kbd> on the focused note, makes a task and keeps the note. The task takes the note's title (an untitled note's first line), project and labels. Its chip shows a note icon and the note's title, opens the note, and `origin: note` lists these tasks in a [filter](filters.md).

Under an open note, **Tasks from this note** lists the tasks made from it, the open ones first; tick one there or open it. In the Stream, a note's entry counts its open tasks ("2 tasks"). **Undo** takes the task back. Viewers of a shared project are not offered Make task.

## Turning notes into tasks and back

- **Turn into task** (in a standalone note's menu) makes a task with the note's title, text, project and labels, and moves the note to the Trash.
- **Move note to a new note** (in a task's menu) moves the task's note out into a new standalone note titled like the task, in the task's project; the task keeps its title and its note becomes empty.

Both can be undone with **Undo**. Viewers of a shared project are offered neither. Both work offline and reach your other devices on the next sync.

## Tasks from checklist lines

In a project's note or a standalone note, put the caret on a checklist line, or select several lines, and press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd> (<kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd> on a Mac), or choose **Make tasks** in the `/` menu. Each checklist line becomes a task, read like [quick add](quick-add.md): "book room friday" is due Friday, "send agenda p1" has priority 1. The tasks go to the note's project, or to the Inbox for a note without one; a ticked line makes a completed task. Each line becomes a link to its task, with the task's circle in front: tick it there to complete the task, and a task completed anywhere else shows as done in the note. Other lines stay as they are, at most 50 lines are turned at once, and <kbd>Ctrl</kbd>+<kbd>Z</kbd> takes back the tasks and the lines together. It works offline. In a task's note the same key makes subtasks instead, keeping each line as the title.

While [Habits](habits.md) is on, **Make habits** (next to Make tasks in the `/` menu and the formatting menu) does the same with habits: a line keeps its repeat rule ("Stretch every weekday") or gets `every day`, and becomes a link to its habit. A line that repeats after completion becomes a plain repeating task, and the app names it.

A [routine](routines.md#notes-in-routines) can do the same on a schedule, when a note gets the label todo, or on the open checkboxes of a note.

## Trash

A deleted note goes to the [Trash](trash-and-history.md) with tasks and projects. Restore it from there, or delete it permanently; the Trash empties itself after the retention period like for tasks, and a project deleted permanently takes its notes with it.

Scripts and AI assistants read and write notes too: see [Notes from scripts and assistants](notes-scripts.md).
