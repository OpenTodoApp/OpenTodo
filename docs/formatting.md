---
title: Format notes and comments
summary: Headings, lists, quotes, code, tables, images, mentions and links to notes, tasks and projects, the / command menu, and turning a checklist line into a subtask.
audience: user
section: Guides
specs: [rich-text-editing, comments, attachments]
screens: []
order: 15
---
# Format notes and comments

<picture><source srcset="images/task-detail-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/task-detail-light.webp" alt="The task panel with formatted notes under the title and the comments below."></picture>

Notes and comments use the same editor, so everything here works in both (except **Make subtask** and links with `[[`, which only notes have). Everything also works offline.

## Type to format

Start a line with `- ` for a bullet list, `1. ` for a numbered list, `[ ] ` for a checklist, `# ` for a heading ([outline](note-outline.md)) or `> ` for a quote. Type ```` ``` ```` and <kbd>Enter</kbd> for a code block, which stays as typed; **Copy** copies it ([Copy a code block](copy-code-blocks.md)). `math` and `mermaid` blocks are drawn ([Formulas and diagrams](formulas-and-diagrams.md)). Select text and press <kbd>Ctrl</kbd>+<kbd>B</kbd> for bold, <kbd>Ctrl</kbd>+<kbd>I</kbd> for italic or <kbd>Ctrl</kbd>+<kbd>K</kbd> for a link (<kbd>⌘</kbd> on a Mac). A click on a link opens it; while you are writing in the note, <kbd>Ctrl</kbd>+click does.

## The / menu

Type `/` at the start of a line or after a space to open a menu of everything the editor can insert: headings, lists, a table, a quote, a code block, a link, an image, today's date, a mention and, in notes, **Link to…** (or type `[[`) a [note, task or project](note-links.md). Keep typing to filter it (`/tab` finds the table), move with <kbd>↑</kbd> and <kbd>↓</kbd>, press <kbd>Enter</kbd> to insert, or <kbd>Esc</kbd> to keep what you typed.

On a phone, a row of buttons (bold, italic, link, lists and **More**) sits above the text while you write. On a computer, the **Formatting** button beside a note or in the comment box shows the same row ([The formatting row](formatting-row.md)), and the comment box's **@** button starts a mention.

## Tables

Choose **Table** from the `/` menu. <kbd>Tab</kbd> moves to the next cell and adds a row at the end; <kbd>Shift</kbd>+<kbd>Tab</kbd> goes back. Right-click a cell, or type `/` in it, to add or delete rows and columns or turn the header row off. A table holds up to 10 columns and 100 rows of plain text.

## Images

Paste a screenshot, drop a picture, or choose **Image** from the `/` menu. The file becomes one of the task's [attachments](attachments.md) and shows where you put it, in its own shape. Select it to describe it for screen readers. A picture whose file was removed shows **Removed image**. Pasting a picture's web address adds a link. With end-to-end encryption the picture is decrypted on your device; on a locked device it reads **Encrypted image**.

## Mention someone

In a shared project, type `@` and a few letters of a member's name and pick them. A mention in a task's notes notifies them once; later edits don't notify them again. After the people, the list offers the [groups of the workspace](workspaces.md#mention-a-group), shown with a group icon: `@Adults` notifies everyone in the group who can see the task.

## Make a checklist line a subtask

In a task's notes, put the caret on a checklist line, or select several, and press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Enter</kbd> (or **Make subtask** in the `/` menu). Each line becomes a link to a new subtask; a ticked line makes a completed one. In other notes it makes tasks: see [Notes, tasks and scripts](notes-to-tasks.md). <kbd>Ctrl</kbd>+<kbd>Z</kbd> takes it back.

## What other apps see

Notes and comments are stored as Markdown text too, so the API, the command line, exports and email show them as `| pipe | tables |`, `> quotes`, fenced code, `![name](attachment:…)` for pictures and `@name` for mentions. A link to a note, task or project is `[Title](?note=<id>)` ([Link notes, tasks and projects](note-links.md)).
