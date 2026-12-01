## 1. Grouping

- [x] 1.1 `views.ts`: `groupTasks` groups by deadline (Earlier, Today, Tomorrow, each later date, No deadline) with the due grouping's day helper, keyed `deadline:`; the logical today it is given (`npm test -- views` "groups by deadline", "logical today")
- [x] 1.2 `types.ts`, `listDisplay.ts`: Deadline offered on projects, label pages, Today, the Inbox and views, not Upcoming (`listDisplay.test.ts` "reads missing, empty and unknown values", `builtinViewOptions.test.tsx`, `listDisplayPanel.test.tsx`)
- [x] 1.3 `listGroups.ts`: Today's chosen grouping by deadline keeps Earlier and Blocked in place, heads its passed group "Deadline passed" and keeps a line within its group; Upcoming's Today portion lists it as one Today group (`listGroups.test.ts` "Start with Today: Today grouped by deadline"); projects and the Inbox keep subtasks under their parent and Later last (`listGroups.test.ts` "Today by deadline", "Inbox by deadline", `listDisplay.test.ts` "groups by deadline", `dayOrderDrop.test.ts` "Today grouped by Deadline", `dayOrder.test.ts`)

## 2. Keys, API and compatibility

- [x] 2.1 `r g e` in the registry and `GROUP_KEYS`, "Group by deadline" in every catalog (`displayKeys.test.tsx` "group by deadline", `shortcuts.test.ts`, `make i18n-check`)
- [x] 2.2 `internal/httpapi/views.go` accepts `group_by` `deadline` (`go test ./internal/httpapi -run View`)
- [x] 2.3 A view grouped by deadline syncs as its string, survives an older client's edit, and an unknown grouping still reads as project (`views.test.ts` "grouping by deadline across builds")

## 3. Docs and checks

- [x] 3.1 `docs/group-and-order.md`, `docs/arrange-built-in-views.md`, `docs/deadlines-and-start-dates.md`, `docs/filters.md`, `docs/api.md`, `docs/sync.md`; `make docs`, `make docs-check`
- [x] 3.2 Changelog fragment `changelog.d/Added/group-by-deadline.md`
- [x] 3.3 `npm run typecheck`, `npm run lint`, `make openspec-validate`
