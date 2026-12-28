## 1. Server

- [x] 1.1 `GET /api/v1/export/archive` on every server, same policy (`policy_test.go` route table, `go test ./internal/httpapi -run 'TestSelfHostedOwnerDownloadsBackup|TestBackupDownload'`)
- [x] 1.2 Encrypted with the backup passphrase on a self-hosted server, never on a host (`TestBackupDownloadHonoursPassphrase`, `go test ./internal/host`)

## 2. Web

- [x] 2.1 Download a backup card on Settings → Server → Backups with what the file holds and whether it is encrypted, translated (vitest `src/app/hostedSettings.test.tsx`, `make i18n-check`)

## 3. Docs and checks

- [x] 3.1 `docs/backups.md`, `docs/settings-server.md`, `docs/api.md`, `docs/openapi.json` (`UPDATE_OPENAPI=1 go test ./internal/httpapi -run TestOpenAPIDescription`), changelog fragment `changelog.d/Added/backup-download.md`, `make docs`
- [ ] 3.2 Go tests, web tests, typecheck and lint, `make openspec-validate`, an independent security review of the diff, CI green
