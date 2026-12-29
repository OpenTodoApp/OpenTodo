# Proposal

## Why

Some people run more than one app of the family: OpenTodo, OpenTodo Family, OpenTodo Read, and OpenTodo People later. Each has its own address, and no app knows the others, so moving from one to another means a bookmark or typing.

The maintainer reviewed clickable prototypes on the real screens of the three apps on 2026-12-27 (computer and phone, light and dark) and chose "A · Riga in fondo": the other apps in a row at the foot of the sidebar, shown as icons only, because the names are long.

This change advances no ROADMAP.md item: the maintainer asked for it on 2026-12-27.

## What Changes

- **One list, kept in OpenTodo.** Each person has one synced list of their apps and addresses. Every app reads it, so an address is never typed in each of them.
- **An app adds itself.** Family and Read put their own address in the list with the token they already hold. An app that cannot is added by hand in Settings → Integrations → Your apps.
- **Icons at the foot of the sidebar.** In OpenTodo the other apps are a row of icons above the account row: one click on a computer, two taps on a phone (the menu, then the icon). The name is the tooltip and the accessible name. With no other app there is no row.
- **Three routes.** `GET /api/v1/apps`, `PUT /api/v1/apps/self` and `DELETE /api/v1/apps/self`, open to tokens limited to workspaces, because Family holds one.
- **The rule for the other apps.** What the row does in Family and Read is written here once; each of them gets its own change in its repository.

## Out of Scope

- The code of Family and Read: a change in each repository, after the routes are in a release.
- Opening the installed phone app instead of its web address. It needs a new release of each phone app and is a later change.
- One sign-in for all the apps: each keeps its own.
- Links to anything that is not an app of the family, notifications or counts on the icons, and a chosen order.
- No new environment variable, no outbound request, no dependency. The op log gains one additive field; nothing is **BREAKING**.

## Capabilities

### New Capabilities

- `your-apps`: the list, its routes, the row, the settings page and what each app of the family does with them.

### Modified Capabilities

- `app-shell`: Compact sidebar on a desktop, Phone drawer.
- `account-access`: Tokens limited to chosen workspaces.
- `settings-navigation`: Settings sub-pages.

## Impact

- Server: `internal/sync/ops.go` (`user_prefs.apps`), a new `internal/sync/apps.go`, a new `internal/httpapi/apps.go`, token revocation, `internal/httpapi/demo.go`.
- Web: `web/src/lib/apps.ts`, `web/src/app/SidebarFooter.tsx`, the phone drawer, Settings → Integrations.
- Docs: a page for people, `docs/api.md`, `docs/sync.md`, `docs/contracts.md`, `docs/interface-guide.md`.
- First load: the row and three small marks; measured with `make bundle-budget`.
