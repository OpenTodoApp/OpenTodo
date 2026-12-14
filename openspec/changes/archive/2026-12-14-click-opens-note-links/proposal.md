## Why

A link in a task's notes did nothing on a plain click (GitHub issue #2956): the notes are always an editor, so the click placed the caret, and only Ctrl or Cmd and a click opened the link. People reading a note expect a link to open.

## What Changes

- A plain click on a link while the notes editor does not have focus opens it, as a tap does on a touch screen, without focusing the editor.
- While writing (the editor has focus), a plain click still places the caret and Ctrl/Cmd-click opens.

## Capabilities

### Modified Capabilities

- `rich-text-editing`: links open by a plain click when the note is not being written in.

## Impact

- `web/src/app/NotesEditor.tsx` (`linkClicks`), a test in `task-detail/noteLinkTap.test.tsx`, `docs/formatting.md`.
