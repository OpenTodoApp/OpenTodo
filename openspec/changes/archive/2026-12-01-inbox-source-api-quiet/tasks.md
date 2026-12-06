## 1. Source line

- [x] 1.1 `taskSource.ts`: a creation by `server` or `server:<token>` reads "Added" (kind `app`); the `api` kind and its icon in `TaskRow.tsx` go (`npm test -- taskSource inboxSplit`)
- [x] 1.2 "Added through the API" removed from every catalog (`make i18n-check`)

## 2. Docs and checks

- [x] 2.1 Docs: `docs/process-the-inbox.md` ("Rows show their source and age") and `docs/task-history.md` (History names the API) stay true unchanged; `make docs`, `make docs-check`
- [x] 2.2 Changelog fragment `changelog.d/Changed/inbox-source-api-quiet.md`
- [x] 2.3 `npm run typecheck`, `npm run lint`, `make openspec-validate`
