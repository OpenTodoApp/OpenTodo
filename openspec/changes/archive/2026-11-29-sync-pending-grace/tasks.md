## 1. Specs

- [x] 1.1 Delta for `app-shell` "Sync status is quiet": pending words after a 5-second grace while online. Verified by `make openspec-validate`.

## 2. Indicator

- [x] 2.1 `SyncStatus` keeps the quiet dot for the first `PENDING_GRACE_MS` of an online pending state, with "{n} pending" in its name and tooltip, then shows the words. Verified by `npx vitest run src/app/SyncStatus.test.tsx` ("an edit that uploads within the grace…", "changes still waiting after the grace…", "offline with changes pending names them at once").
- [x] 2.2 `docs/offline-and-sync.md`: "3 pending" means changes still waiting after five seconds. Verified by `make docs-check`.

## 3. Check

- [x] 3.1 `npx tsc -b`, `npm run lint`, the touched suite, `make openspec-validate`, `make docs`, `make docs-check`.
