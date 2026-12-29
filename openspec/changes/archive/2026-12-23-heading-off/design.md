# Design

## D1. The toggle reads the caret's line

`toggleHeading(level)` looks at the parent of the selection's start: a heading of the same level becomes a paragraph, anything else gets `setBlockType(heading, { level })` as before. A selection over several lines follows its first line, like ProseMirror's own `setBlockType`.

## D2. Normal text only where it changes something

The command is `setBlockType(paragraph)`, the same as `Ctrl+Alt+0`, and is `available` only when the caret's line is not a paragraph and the command applies (a heading or a code block). On a paragraph the More menu stays as long as it is today.

## Data model

None: headings and paragraphs are existing nodes of the note document; the change is an ordinary block edit, recorded and merged like any other.

## Interface budget

No new chrome: one item in existing menus, shown only on a heading or a code block. No new shortcut.
