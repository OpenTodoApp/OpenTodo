## Why

`app-links` lets links to other apps open from notes, comments and a task's origin, but **Attach › Add a link…**, the one place made to hold a link on a task, refuses them: it accepts only `http(s)`, the server's attachment check rejects any other scheme, and opening a stored one does nothing (#2616).

## What Changes

- **Add a link…** accepts a link to another app (the `app-links` grammar and deny list), stored as written, named after its scheme ("Obsidian") when no name is given; so does `POST /api/v1/tasks/{id}/attachments`.
- The server's `url` check on attachment operations accepts an app link besides an `http(s)` URL with a host.
- Opening such an attachment goes through `openAppLink`: the viewer's own list and the first-open confirmation; a viewer whose list doesn't allow it gets a message naming the Settings page. The task row's first link counts it, shown through the origin chip, which already handles app links.
- The attachment list shows the scheme (`obsidian:`) in place of a host.

Out of scope: quick add's links typed in a title (it finds `http(s)` addresses in free text; an app link there is not proposed), naming an Obsidian link after its note. Advances no ROADMAP milestone item; extends `app-links` and `attachments`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `attachments`: a link attachment may hold a link to another app.
- `app-links`: link attachments open for the viewer's list only.

## Impact

- `internal/sync/entitychecks.go` (attachment `url`), `internal/httpapi/attachments.go` (default name); `web/src/lib/linkAttachment.ts`, `attachments.ts`, `attachmentOpen.ts`, `web/src/app/task-detail/AttachmentsRow.tsx`. No new field, no op schema change. An older server rejects an app link attachment from a newer client as before (the op is refused, nothing stored).
