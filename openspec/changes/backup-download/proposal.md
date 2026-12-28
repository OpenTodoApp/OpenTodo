# Proposal

## Why

A self-hosted owner asked on Discord how to download a backup of the server from the web app (2026-12-28). Today Settings → Server → Backups writes archives only to a folder on the server, S3 or WebDAV; someone without shell access to the machine, or without an S3 or WebDAV store, has no way to take a copy home. A hosted tenant's owner already has exactly this download ("Download your data", `multi-tenant-host`), in the backup archive format.

## What Changes

- **The owner downloads a backup from the browser.** Settings → Server → Backups gets a **Download a backup** card with one button. It saves the whole server as it is now as one backup archive, the file a scheduled backup writes, which the web restore and `opentodo restore` read.
- **The same route as on a host.** `GET /api/v1/export/archive` now exists on every server, with the policy it already had: owner only, a recently confirmed session or an `admin` token, refused on the demo, `Cache-Control: no-store`, recorded as `export.requested` with format `archive`.
- **It honours the backup passphrase.** On a self-hosted server with a backup passphrase the archive is encrypted with it (`….tar.gz.enc`), as scheduled backups are; the card says whether it is. A hosted tenant's archive stays unencrypted (its backup settings belong to the operator).
- **The card says what the file holds**: every account, task, note, file and setting, with everyone's sign-in data.

Not **BREAKING**: no op field, entity, setting, env var or dependency. One route that answered 404 on a self-hosted server now answers there.

Out of scope: a download link that works without the session, a download of one past archive from the destination, choosing what goes in the archive, a separate passphrase for the download, deleting completed tasks on a schedule (asked in the same conversation, a separate change).

Roadmap: none; a small evolution of Backups, the owner's data ownership principle.

## Capabilities

### Modified Capabilities

- `backups`: a new requirement "Download a backup from the browser".

## Impact

- Server: `internal/httpapi/router.go` (the route moves from the hosted-only registration to the backups routes), `internal/httpapi/hosted.go` (the handler encrypts on a self-hosted server with a passphrase), `internal/backup/export.go` (`Export` and `ExportName` take `encrypt`, `ExportEncrypted`), `internal/host/operator.go` (the operator's export stays unencrypted).
- Web: `ServerArchivePanel.tsx` (the card for both places, with the encryption state), `settingsPages.tsx`, `settingsCopy.ts`, `settingsIndex.ts`, locales.
- Docs: `docs/backups.md`, `docs/settings-server.md`, `docs/api.md`, `docs/openapi.json`.
