# Tasks

## 1. Server

- [x] 1.1 `keepHourly`, `keepDaily`, `keepWeekly` on `backup.Retention`, validated 0–1000 with the field named on error. Verify: `go test ./internal/backup -run TestSettingsValidation`.
- [x] 1.2 `retentionVictims` keeps the union of *keep last* and the tiers in the server's zone, with the age limit and the safety rules unchanged. Verify: `go test ./internal/backup -run 'TestRetention'` (table-driven `TestRetentionTiers`, including time zones, ISO weeks across the new year, gaps, the age limit and the archive just written).
- [x] 1.3 Presets `OPENTODO_BACKUP_KEEP_HOURLY`, `_KEEP_DAILY`, `_KEEP_WEEKLY`. Verify: `go test ./internal/config ./internal/backup -run Preset`.

## 2. Web

- [x] 2.1 Three number fields in the Retention group and the tiers in the summary row. Verify: `npx vitest run src/app/backupsScreen.test.tsx` in `web/`; `make shots` of the backup settings at 1280 and 390 px.
- [x] 2.2 Translations of the summary strings. Verify: `make i18n-check`.

## 3. Docs

- [x] 3.1 `docs/backups.md`, `docs/api.md`, `docs/self-hosting/configuration.md`. Verify: `make docs-check` and `go test ./internal/config` (environment variable docs test).
