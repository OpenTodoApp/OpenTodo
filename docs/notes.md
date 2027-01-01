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

<picture><source srcset="images/notes-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/notes-light.webp" alt="The Notes page: the projects that hold notes, then a wall of sheets, each with its title, the start of the note, its project and when it changed."></picture>

The **Notes** page lists your notes, such as a packing list, and your projects' notes; type `kind:task` in its search field to add tasks' notes. Switch the sidebar to **Notes** with the control under the workspace name, or press `g` then `e`.

## Spaces in the sidebar

The switch at the top of the sidebar shows **Tasks** (Inbox, Today, projects, labels), **Notes** (**All notes**, your pinned notes and the projects that hold notes, each with how many; choose one to list its notes) or, with [Habits](habits.md) on, **Habits**. Opening a note shows Notes, a habit shows Habits, a task or task view shows Tasks. With two spaces, a click anywhere on the switch opens the other. Each device remembers its space; on a phone the control tops the menu and the tab bar stays.

## The sheets

Notes opens on the **Sheets**, a wall of small pages: a note's picture, its title and its start, with its checklist, table or formula. The foot says where the note lives and when its text last changed. The latest change comes first unless you [sort them](notes-sort.md).

First come **Today** (with [daily notes](daily-notes.md) on), **From your notes**, the open tasks you made from notes, and your **pinned** notes. The projects that hold notes sit above the wall: choose one to see only its notes. Or narrow the notes with tokens such as `@errand`: see [Narrow notes with tokens](note-tokens.md).

Choose a sheet to open it: a task's note opens the task, a project's note opens the project with its note ready, and a standalone note opens as its own page (see [The note page](note-insert-and-details.md)).

## Sheets, List, Stream and Graph

The switch at the top of the page changes how notes show; `v` moves to the next one. The **List** has one row per note, with its labels. The [Stream](notes-stream.md) groups notes by day, and the [Graph](notes-graph.md) draws how they link. Each device remembers the one you chose last.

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
