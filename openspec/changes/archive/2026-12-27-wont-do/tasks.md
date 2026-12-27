# Tasks

## 1. App

- [x] 1.1 `planWontDo` in `web/src/lib/bulk.ts` and the bulk action `wont-do` with its toast (vitest `bulk.test.ts`: plain, subtasks, keep-open, recurring skips, reopen clears).
- [x] 1.2 Won't do in the row menu and bulk bar (`BulkActions.tsx`) and the task page menu (`TaskActionsMenu.tsx`), only while a chosen task is open (vitest menu tests).
- [x] 1.3 The row and the task page: faint without strike, a dash in the circle, "Won't do" in the accessible name (vitest `TaskRow` test; shots at 1280 and 390 px, light and dark).
- [x] 1.4 Strings in every catalog (`npm run i18n:check` via `npm run check`).

## 2. Vault and Obsidian

- [x] 2.1 Go `internal/vault`: `[-]`, `❌` as a field, `Cancelled`/`CancelDate`, `LineFields` `cancelled`, print, view, merge, recurring skip; SilverBullet unchanged (`go test ./internal/vault`).
- [x] 2.2 Shared vectors regenerated with new cases (`UPDATE_LINE_VECTORS=1 go test ./internal/vault -run TestLineVectors`).
- [x] 2.3 The plugin's `obsidian/src/vault` mirrors 2.1 (`npm test` in `obsidian/`, size budget `npm run build`).

## 3. Server

- [x] 3.1 CalDAV encode `STATUS:CANCELLED`, decode `Cancelled`, writes set `skipped` (`go test ./internal/caldav ./internal/httpapi/davroutes`).
- [x] 3.2 `RecurringCompletion` records a skipped occurrence when the write is skipped (`go test ./internal/sync`).
- [x] 3.3 `complete_tasks` `wont_do` (`go test ./internal/agenttools`).

## 4. Docs and checks

- [x] 4.1 Guides: tasks, vault/Obsidian, CalDAV; `make docs`, `make docs-check`.
- [x] 4.2 Changelog fragment `changelog.d/Added/wont-do.md`.
- [x] 4.3 `make check`; `npx openspec validate --all --strict`.
