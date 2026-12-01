## 1. Specs

- [x] 1.1 Delta for `app-shell` "Sync status is quiet": a retry keeps the words of the state it started from. Verified by `make openspec-validate`.

## 2. Indicator

- [x] 2.1 `SyncStatus` holds the last settled state while a sync runs from a state that needs attention, with a pulsing dot. Verified by `npx vitest run src/app/SyncStatus.test.tsx` ("keeps … beside a pulsing dot through each retry", "keeps one announcement and the detail while a failed sync retries", "a retry that succeeds settles on the quiet dot").

## 3. Check

- [x] 3.1 `npx tsc -b`, `npm run lint`, `npm run build` and the touched suite in web/, `make openspec-validate`, `make docs`, `make docs-check`.
