# Design

## D1. The GitHub syntax, not a new node

A callout is a blockquote whose first textblock starts with `[!KIND]`. Keeping it a quote means no schema change, no op change and no new Markdown: GitHub, Obsidian and most Markdown tools already read it, and every reader of notes (API, CLI, MCP, export, encrypted notes) sees the same text. The Markdown writer leaves `[!KIND]` at the start of a line unescaped; other `[` stay escaped.

## D2. Drawn with decorations in the editor

The editor adds a node decoration (class and `data-callout`) on such a blockquote and an inline decoration on the marker, which hides it and shows the kind's name in its place unless the caret is inside the marker. Typing `[!TIP]` at the start of a quote therefore turns it into a callout at once, and deleting the marker turns it back. Five kinds, each with a status colour pair already in the theme (info, success, accent, warning, danger) and an icon in rendered Markdown.

## D3. Print and download from the note's menu

Print copies the drawn note (title, then the editor's or the rendered body, controls and `contenteditable` removed) into `<article id="print-note">` under `<body>`, marks `:root[data-print-note]`, and calls the shared `printList()` (which holds the live streams for Safari). The print stylesheet hides `#root` and shows only the copy; it is removed on `afterprint`. Copying what is on screen keeps drawn formulas, diagrams and callouts without a second renderer. Download writes `# Title` plus `noteText()` (the note and its pending appends) through `saveFile`, which the native shells already save. PDF is the browser's own "Save as PDF" in the print dialog, so no PDF library is added.
