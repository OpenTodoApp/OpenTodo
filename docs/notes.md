---
title: Notes
summary: Find every task note and project note in one place, write notes that are not tasks, search them on your device, and turn a note into a task or a task's note into a note.
audience: user
section: Guides
specs: [notes-page, standalone-notes, app-shell]
screens: [notes, features/notes]
order: 15
---
# Notes

<picture><source srcset="images/notes-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/notes-light.webp" alt="The Notes page: the search field, then one line per note with its kind, title, project, labels and when it changed."></picture>

The **Notes** page lists your notes, such as a packing list, and your projects' notes; type `kind:task` in its search field to add tasks' notes. Switch the sidebar to **Notes** with the control under the workspace name, or press `g` then `e`.

## Spaces in the sidebar

The switch at the top of the sidebar shows **Tasks** (Inbox, Today, projects, labels), **Notes** (**All notes**, your pinned notes and the projects that hold notes, each with how many; choose one to list its notes) or, with [Habits](habits.md) on, **Habits**.. Opening a note shows Notes, a habit shows Habits, a task or task view shows Tasks; Each device remembers its space; on a phone the control tops the menu and the tab bar stays.

## The list

The list opens on the notes home: **Today** (with [daily notes](daily-notes.md) on) and a field that adds a line to it, **From your notes** and **Pinned** notes as cards. Below, **All notes** lists every note, the latest change first unless you [sort them](notes-sort.md), 50 at a time, with **Show more** and a count of all of them. A note counts as changed when its text changes: moving a task to another day does not move its note up the list.

Each note is one line: its kind, its title (with a paperclip and a count when it holds files), where it lives (its project, or Inbox), its labels and when it last changed. On a phone a long title takes two lines, above the time and place. A completed task and an archived project are marked. Open a row: a task's note opens the task, a project's note opens the project with its note ready, and a standalone note opens as its own page (see [The note page](note-insert-and-details.md)).

Narrow the list with tokens such as `in:Renovation` or `@errand`: see [Narrow notes with tokens](note-tokens.md).

## Writing a note

**New note** (or `q` on the page) creates a standalone note, as does typing a title in the search field and pressing <kbd>Enter</kbd> when no note matches. Give it a title, format it like a task note, and choose a project and labels below it. An untitled note goes by its [first line](notes-stream.md). See [Note templates](note-templates.md) and [Daily notes](daily-notes.md). A note can also start from [your voice](voice-notes.md), [a photo](scan-to-note.md), [a web page](capture.md#browser-extension) or [another app](import.md#notes-from-other-apps-markdown-notes-enex). Notes save as you type and sync like everything else, offline included.

On phones, Back finishes a note.

There are no folders: projects and labels organise notes. A note in a shared project is shared with that project: editors can change it [together](write-together.md) and viewers can read it. Alone, a note is shared only as a [note page](note-pages.md). Moving a note into a project that is shared differently makes a copy and removes the original, as for tasks.

Mentions and **Make subtask** need a task; images and [files](attachments.md) stay with the note.

## Linking notes, tasks and projects

Type `[[` in a note to link to another note, a task or a project; what links to a note shows at its end. See [Link notes, tasks and projects](note-links.md). **Show connections** draws one item's: [See an item's connections](note-connections.md); **Graph** shows them all: [See all your notes as a graph](notes-graph.md).

## Searching and pinning

Search and its tokens, writing from the search field and pinned notes are described in [Find, pin and start notes](notes-home.md).

To turn a note into a task or [a project](note-to-plan.md), move a task's note out, or work with notes from scripts and assistants, see [Notes, tasks and scripts](notes-to-tasks.md). The [vault](vault.md#notes) keeps notes as files.
