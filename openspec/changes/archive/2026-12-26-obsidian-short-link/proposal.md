## Why

After sending, a line gains `[opentodo:: <server>/?task=<id>]`. The address is often longer than the task, and a note with several sent lines gets hard to read (GitHub issue 3547).

## What Changes

- Reading view shows each `[opentodo:: <http(s) link>]` field as a link with the text "OpenTodo" that opens the task (a Markdown post-processor).
- Live Preview does the same with an editor decoration, except on the lines the cursor or a selection touches, where the full text shows for editing, like Obsidian's own links. Source mode is unchanged.
- The text in the file stays exactly as written, so "already sent", link repair and Dataview keep working.

## Capabilities

### Modified Capabilities
- `obsidian-plugin`: how the link of a sent line is shown.

## Impact

`obsidian/src/shortLink.ts`, `shortLinkEditor.ts`, `main.ts`, `styles.css`. `@codemirror/*` is provided by Obsidian (external), so no dependency. main.js grows 2.5 KB (416.5 → 419.0 KB); the budget goes from 418 to 420 KB.
