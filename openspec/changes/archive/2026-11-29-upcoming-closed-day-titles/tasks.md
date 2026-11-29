## 1. Specs

- [x] 1.1 Delta for `builtin-view-options` "Calm Upcoming" and `task-list-presentation` "Group headers". Verified by `make openspec-validate`.

## 2. List

- [x] 2.1 `HeadedGroup` draws any collapsed Upcoming day as the summarised bar (first titles, spacing, `data-day-summary-bar`). Verified by `npx vitest run src/app/calmUpcoming.test.tsx` ("A day closed by hand", "Today grouped by None…", "A project's date group"), `src/app/upcomingAgenda.test.tsx` (a day with only a meeting keeps a plain bar), and `src/app/groups.test.tsx` (a collapsed Upcoming day keeps its titles).
- [x] 2.2 `docs/today-and-upcoming.md` says a closed day shows its first titles. Verified by `make docs-check`.

## 3. Check

- [x] 3.1 `npx tsc -b`, eslint on the touched files, the touched suites, `make openspec-validate`, `make docs`, `make docs-check`.
