# Proposal

## Why

Issue #2464 asks for Markdown in titles: `[Review project documentation](https://example.com)` in a task title (habits included) read as "Review project documentation" and clickable from the list, app deep links too, a pasted URL turned into such a link, and more generally basic Markdown in task and note titles. The row's own link (opening a task's first link attachment from its row) shipped separately as `row-link`; this part is a product decision, because a title is not only read by the web app's rows.

Today a title is plain text everywhere. `[text](url)` shows its brackets in rows, on the task page, in notifications, in the calendar feed and CalDAV `SUMMARY`, in exports, in the CLI, and in what the assistant and MCP read. A link typed in quick add or while editing a title already leaves the title and becomes a link attachment (`quick-add-links`), which is the opposite of "auto-convert a pasted URL to a Markdown link".

## Options

**A. Links only, read as their text (recommended).** `[text](url)` in a task or habit title is stored as written and read as `text` wherever the app shows the title (rows, cards, the task page while not editing, Today's habit cards, search results, notifications the device shows, the window title). The link opens from the row's link item (`row-link`), which takes a title's first link when the task has no origin; on the task page the text is a real link. Only `http`, `https`, `mailto` and the viewer's allowed app links (`app-links`) open; anything else reads as its text with no link. The title field shows the Markdown while editing. Server-side readers (CalDAV, iCal feed, exports, REST, CLI, MCP, the assistant, email digests) keep the stored text as is. No new op field, setting or dependency.
- For: one more convention, a small parser shared with the existing note link grammar, no change to the row's anatomy (a link never sits inside the row's open button).
- Against: the text in the row is not itself a link; the link is one item at the row's end.

**B. Links inside the row's title.** As A, but the link's text is a link inside the row. The row's title is the row's open button today (one target per row, keyboard and swipe rules, "Click a task to"); a link inside it is invalid HTML and an accessibility failure, so the title would have to leave the button and the row get two targets. This touches "One row anatomy", "Click a task to", swipe and drag rules on every list, the board and the phone.

**C. Basic Markdown formatting in titles** (bold, italic, inline code, for tasks and notes). A title with `*`, `_` or backticks (`5 * 3`, `snake_case`, a file name) would change on screen for people who never meant Markdown. It needs an off-by-default preference, a projection for every reader that is not the web app, and rules for search and sorting. Not recommended now.

**Pasting a URL into a title** keeps today's behaviour (`quick-add-links`: it becomes an attachment, which the row now opens). Turning it into `[host](url)` would make two rules for the same gesture.

## What Changes (option A)

- A task or habit title's `[text](url)` reads as `text` in every place the web app and the shells show it, and as a link on the task page and the habit page; the editing field shows the source.
- The row's link item (`row-link`) takes the title's first openable link when the task has no origin, before its link attachments.
- Safety: rendered as React text and anchors only (no HTML from a title), only `http(s)`, `mailto` and allowed app links open, the deny list and control-character rules of `app-links` apply, the stored title is never rewritten.

Not **BREAKING**. Out of scope: options B and C, note titles, routines, server-side projections.

Roadmap: for [#2464](https://github.com/OpenTodoApp/OpenTodo/issues/2464), after `row-link`.

## Capabilities

### Modified Capabilities

- `task-management`: a new requirement "Links in titles" (titles may hold Markdown links, read as their text; the row's link item takes a title's link first).

## Impact

Web only: a title reader (`web/src/lib/titleLinks.ts`) used by the row, cards, the task and habit pages, search results and local notifications. No server, sync or schema change.
