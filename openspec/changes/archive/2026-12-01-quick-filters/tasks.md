# Tasks

## 1. Data

- [x] 1.1 Add `user_prefs.quick_filters` to `internal/sync/ops.go`, regenerate (`UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`), update the schema fixture and the v1 surface; a Go test that it is a personal pref (`go test ./internal/sync ./internal/httpapi`)
- [x] 1.2 `lib/quickFilters.ts`: parse and write the order, unknown ids kept, empty as the default (`npx vitest run src/lib/quickFilters.test.ts`)

## 2. Menu

- [x] 2.1 `ActionMenu`'s `startPicker` opens a step item too (`npx vitest run src/ui/ActionMenu.test.tsx`)
- [x] 2.2 `QueryFilterForm` shared by the Calendar's dialog and the Custom… step (`npx vitest run src/app/calendar`)
- [x] 2.3 `ListFilter`: quick filters, Custom…, Edit quick filters…, Clear filter; the query chip opens Custom… (`npx vitest run src/app/task-list`)
- [x] 2.4 Inbox and Today query filters (`npx vitest run src/app`)
- [x] 2.5 The phone overflow: the quick filters as before, and Filter… in every list (`npx vitest run src/app src/phone`; `phoneLists.test.tsx` lists Filter… for the Inbox and Today, a change for the phone screen owner)
- [x] 2.6 Stories for the menu and its steps; UI baselines

## 3. Docs and checks

- [x] 3.1 Docs (built-in views, calendar filter, interface guide), changelog fragment, catalogs (`make docs-check`, `make i18n-check`)
- [x] 3.2 `npm run typecheck`, `npm run lint`, `make openspec-validate`, `make repo-check`, `make bundle-budget`
