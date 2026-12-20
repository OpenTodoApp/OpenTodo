# Proposal

## Why

Issue #3306: a calendar app that keeps a web link in a task's `URL` field (a page shared into a reminders app, then synced over CalDAV) sends it as the VTODO `URL` property. OpenTodo keeps that line only as client data, so the link shows nowhere and cannot be opened. A link into another app already becomes the task's origin ([app-links](../2026-11-20-app-links/) D5); a web address was left out.

## What Changes

- **A web `URL` becomes the origin.** An `http` or `https` VTODO `URL` becomes the task's origin when the task has none, exactly as an app link does: `{kind: "url", provider: "caldav", url}`. The row shows its host at its end and opens the page in a new tab, and the task page shows it, as for any origin with a URL.
- **Same rules as an app link.** A later `URL` updates an origin CalDAV set; an origin from anywhere else is never replaced; any other scheme (`javascript:`…) is ignored. The `URL` line stays client data and is served back unchanged.

Not **BREAKING**: no new op field, entity, route, setting, mandatory env var or dependency.

Out of scope: clickable addresses in a title ([#2464](https://github.com/OpenTodoApp/OpenTodo/issues/2464)); turning addresses in a CalDAV `DESCRIPTION` into attachments; writing an origin back as a `URL` line for tasks that did not come from CalDAV.

Roadmap: a `caldav-web-url` row in 0.20 "Everywhere" ([ROADMAP.md](../../../../ROADMAP.md)), for [#3306](https://github.com/OpenTodoApp/OpenTodo/issues/3306).

## Capabilities

### Modified Capabilities

- `app-links`: "CalDAV URL as origin" covers an `http(s)` `URL` too.

## Impact

- Server: `internal/httpapi/davroutes/origin.go` and its test `internal/httpapi/caldav_applink_test.go`.
- Docs: `docs/caldav.md`.
- No web, sync or schema change.
