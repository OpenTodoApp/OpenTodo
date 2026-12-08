# Proposal

## Why

Issue #2464 asks for a task's link to open from the list, without opening the task first, as Apple Reminders does with its link icon. A link typed in quick add or a title, or added with **Attach › Add a link…**, becomes a link attachment ([quick-add-links](../2026-11-22-quick-add-links/)), and a row shows it only as a paperclip count. A task's origin already opens from the row's trailing group; its links do not.

The issue also asks for Markdown links and formatting in task, habit and note titles. That is a separate, larger decision (a row's title sits inside its open button, and the title text is used as is by CalDAV, exports, notifications, the assistant and the CLI), so it is proposed apart. This change is the smaller part that stands on its own.

## What Changes

- **A row shows its first link.** A task whose row shows no origin and that has at least one link attachment of its own (not one on a comment) shows the earliest one in the row's trailing group, exactly where and how an origin shows: the link icon and the host, quiet like the counts, the attachment's name as its tooltip when it says more than the host. It opens the page in a new tab without the referrer and never opens the task; its accessible name is "Open link <name>".
- **The origin wins.** A row shows one item at its end: the origin when there is one, else the first link. The other links stay in the task's attachments, counted by the paperclip as before.
- **Safe addresses only.** Only an `http` or `https` address, as the device reads it after any decryption, is shown; anything else is not shown in the row (the task's attachments still list it).
- **Same rules as the origin.** The display option that hides the origin hides the link too; the trailing group's width is decided once for the list, a link counting like an origin; on a row under 30 rem it is its icon only; on the phone row it is left to the task page; a card ends with it.

Not **BREAKING**: display only, no new op field, entity, route, setting, mandatory env var or dependency.

Out of scope: Markdown or links in titles (proposed separately); several links in one row; links on the Habits screen and Today's habit cards; links into other apps as attachments (link attachments stay `http(s)`).

Roadmap: adds a `row-link` row to 0.20 "Everywhere" ([ROADMAP.md](../../../../ROADMAP.md)), for [#2464](https://github.com/OpenTodoApp/OpenTodo/issues/2464).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-list-presentation`: a new requirement "A task's link in its row".

## Impact

- Web: `web/src/lib/attachments.ts` (`firstLinkOf`, `rowLinks`), `web/src/app/useCommentCounts.ts` (one shared live query for every row), `TaskRow`, `OriginChip`, `web/src/lib/rowSlots.ts` and its two callers.
- Docs: `docs/attachments.md`.
- No server, sync or schema change.
