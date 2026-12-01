## 1. Specs

- [x] 1.1 Deltas for `app-shell`, `offline-first-sync` and `design-system`. Verified by `make openspec-validate`.

## 2. Indicator

- [x] 2.1 `syncSeverity` and `SyncStatus` show nothing while healthy, a warning or an error with words, icon and accessible name otherwise; the online pending grace goes. Verified by `npx vitest run src/app/SyncStatus.test.tsx` ("SyncStatus while sync is healthy", "SyncStatus severity", "SyncStatus in error state", the retry and stale suites).
- [x] 2.2 The footer row loses the dot; the status takes the brand line's slot. Verified by `npx vitest run src/app/sidebarFooter.test.tsx src/app/sidebar.test.tsx src/app/sidebarBrandLine.test.tsx`.
- [x] 2.3 Settings → Data says whether live updates are connected. Verified by `npx vitest run src/app/dataSettings.test.tsx` ("live updates").
- [x] 2.4 `Shell/Sync status` stories for each state. Verified by `make ui-lint` and the UI check on the pull request.
- [x] 2.5 Unused strings leave the catalogs. Verified by `make i18n-check`.

## 3. Docs and check

- [x] 3.1 `docs/offline-and-sync.md` describes the new status; changelog fragment `changelog.d/Changed/sync-indicator-attention.md`. Verified by `make docs` and `make docs-check`.
- [x] 3.2 `npm run typecheck`, `npm run lint` (with knip), the touched suites, `make ui-lint`, `make bundle-budget`, `make openspec-validate`.
