# Tasks

## 1. Data
- [x] 1.1 The fields in `internal/sync/ops.go` and the generated schema (`go test ./internal/sync ./internal/httpapi -run 'Schema|Surface'`)
- [x] 1.2 Reading and writing the choice, the device's old values as a fallback (vitest `src/lib/listDisplay.test.ts`, `src/app/projectCompleted.test.tsx`)

## 2. Lists
- [x] 2.1 The Completed group of every list, patched after each change (vitest `src/app/completedEverywhere.test.tsx`)
- [x] 2.2 Projects and boards on the synced choice (vitest `src/app/projectCompleted.test.tsx`, `src/app/boardCompleted.test.tsx`, `src/app/completedInPlace.test.tsx`)
- [x] 2.3 Done today in every mode (vitest `src/app/todayShowCompleted.test.tsx`)
- [x] 2.4 The phone and the native lists

## 3. Display options
- [x] 3.1 Completed tasks in every list's panel, Keep completed tasks in place under it in a project; both leave the Project menu
- [x] 3.2 Stories and baselines (`make ui-check`)

## 4. Docs and checks
- [x] 4.1 Guide pages, changelog fragment, ROADMAP row (`make docs docs-check i18n-check`)
- [x] 4.2 `make check`
- [x] 4.3 Shots at 1280 and 390 px, light and dark; design and security review
