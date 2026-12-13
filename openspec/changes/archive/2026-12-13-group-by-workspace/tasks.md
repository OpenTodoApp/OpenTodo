# Tasks

- [x] 1.1 `groupTasks` groups by workspace; `viewGroupOptions` offers it with several workspaces; `lib/views.test.ts`.
- [x] 1.2 The display panel of a saved view and of the New view page offers Workspace; `app/views/viewsAndDisplay.test.tsx`, `app/displayKeys.test.tsx` still pass.
- [x] 1.3 `/api/v1/views` accepts `group_by` `workspace`; `go test ./internal/httpapi -run TestViewsCrud`.
- [x] 1.4 Guides (`docs/filters.md`, `docs/api.md`), changelog fragment; `make docs`.
