## Context

The capture screen (`/share`) already offers Task or Note (`capture-to-note`). Notes accept pending appends from writers that cannot edit the document (rule 5 in docs/sync.md).

## Goals / Non-Goals

**Goals:** a clipped passage reads as a quote with its source; one note per page gathers its highlights; one right-click from the extension.

**Non-Goals:** fetching the page or its readable text; highlighting on the page itself; Quick save of notes from the extension popup.

## Decisions

### D1 The clip format
As a note, the proposed text is the shared text as a Markdown quote (each line `> `), a blank line, then `[title](url)` (the host when there is no title). Without text it is the link alone; without a URL, the quote alone. Text the person has not edited follows the Task/Note switch, so switching back gives the task's plain description.

### D2 One note per page
The note for a page is the live, non-template note whose text contains `](url)`, the most recently changed when several do. When one exists, the screen shows **Add to <title>**, ticked, and hides the title field; saving adds the text, minus its trailing source line, as a pending append and opens that note. An append, not a document edit, so the clip merges with edits on other devices and works offline. Unticking makes a new note as before.

### D3 The extension
A context-menu entry **Clip to note in OpenTodo** (pages and selections) always opens the capture screen with `kind=note`; the popup stays task-only, so Quick save never writes notes. The `kind` survives the first-run detour through the options page. `parseShare` accepts `kind=note` and the screen opens on Note without changing the remembered choice's meaning for later shares.

## Risks / Trade-offs

- Matching by URL text misses the same page under another address (tracking parameters) → acceptable; the person can untick and the note can be merged by hand.
