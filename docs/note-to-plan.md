---
title: Make a project from a note
summary: Turn a note's headings into sections and its lists into tasks of a new project, with the note and the tasks linked both ways.
audience: user
section: Guides
specs: [note-to-plan]
screens: []
order: 19
---
# Make a project from a note

<picture><source srcset="images/note-to-plan-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/note-to-plan-light.webp" alt="The note Bathroom refresh after Make a project: its list lines under the headings Before the plumber and Painting now have task circles, one ticked, and the note lists the new project and the tasks made from it."></picture>

A plan often starts as a [note](notes.md): a few headings, a list under each. **Make a project** turns it into a project you can work through, without copying anything by hand.

## Make the project

In a standalone note, type `/` and choose **Make a project** (on a phone it is also in the toolbar's **More** menu). The app creates a project named after the note:

- Each heading with list lines under it becomes a section, in the same order.
- Each line of a list at the top level becomes a task in the section of the heading above it. Lines before the first heading go to the project without a section. A ticked line makes a completed task.
- A line is read like [quick add](quick-add.md): "order grout friday p2" is due Friday with priority 2.
- Nested lines, paragraphs and lines that are already tasks stay as they are. At most 100 lines are turned at once.

<kbd>Ctrl</kbd>+<kbd>Z</kbd> (<kbd>⌘</kbd>+<kbd>Z</kbd> on a Mac) right after takes back the project and the lines together. It works offline.

## The note and the project stay linked

Each turned line becomes a link to its task with the task's circle in front, as with [Make tasks](notes-to-tasks.md#tasks-from-checklist-lines): tick it in the note or in the project, and both show it done. The tasks name the note as where they came from, the note lists them under **Tasks from this note**, and the project's note starts with a link back to the note.
