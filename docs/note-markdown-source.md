---
title: Edit a note's Markdown
summary: Switch any note to its Markdown source, edit it as plain text and switch back; edits merge with other devices like any note edit.
audience: user
section: Guides
specs: [rich-text-editing]
screens: []
order: 16
---
# Edit a note's Markdown

<picture><source srcset="images/note-markdown-source-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/note-markdown-source-light.webp" alt="A note shown as its Markdown source: a heading, a checklist and a paragraph as plain monospace text, with the Markdown button pressed in the note's corner."></picture>

Notes are written as formatted text and kept as Markdown. To see and edit the Markdown itself (to fix a list, or to paste text written elsewhere), switch the note to its source:

- press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> (<kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>M</kbd> on a Mac) in the note,
- choose **Markdown** in the `/` menu, or
- on a computer, choose the **Markdown** button in the note's top corner.

The note shows its Markdown as plain text in the same place. Edit it, then press the same key or button to go back to formatted text, with the cursor in the block where you were. The note stays in its source until you switch back or close it; it opens as formatted text next time.

Your edits are saved as you pause, block by block: only the paragraphs, lists or tables you changed are replaced, so mentions and images in the rest of the note stay as they are. Edits from your other devices or from people you share the project with merge with yours, and appear in the source without moving your cursor. It works offline like any note edit.

If you may only read a note, its source is shown read-only.

## Markdown while you write

In formatted text, the Markdown of a bold, italic, struck, code or linked phrase shows faintly around it while the caret is inside, and a heading shows its `#` in the margin. At the end of a bold or italic phrase the caret is inside it, `**word|**`, and what you type continues the formatting; <kbd>→</kbd> steps out to `**word**|` without moving, so what you type next is plain. Turning **Bold** off there does the same. <kbd>Backspace</kbd> right after a shortcut gives back what you typed. Quotes, apostrophes, `...` and ` -- ` become typographic as you type, never in code, and a code block with a language is coloured. <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>V</kbd> (<kbd>⌘</kbd>+<kbd>Shift</kbd>+<kbd>V</kbd> on a Mac) pastes plain text, without reading it as Markdown.
