## 1. Data

- [x] 1.1 Op fields `undated` (`project_prefs`, `label`, `view`) and `inbox_undated` (`user_prefs`); views API enum; regenerated schema, OpenAPI and v1 surface

## 2. Order and groups

- [x] 2.1 `compareTasks` context `undatedFirst` (due, deadline, date fields) and `groupTasks` puts the "No date" group first (`web/src/lib/views.ts`)
- [x] 2.2 Project, label and Inbox pages read and write the option (`listDisplay.ts`, `listGroups.ts`); saved views (`SavedViewView.tsx`)
- [x] 2.3 More options shows **No date** (`DisplayOptionsBody.tsx`)
- [x] 2.4 vitest `src/lib/listDisplay.test.ts` "No date first (GitHub issue #3264)"

## 3. Check

- [x] 3.1 `vitest` of views and list display, `go test ./internal/sync ./internal/httpapi`, `make docs-check`
