# Tasks

- [x] 1.1 `planDeleteProjects` in `lib/ops.ts` (deleteProject unchanged for one project; a sub-project left out moves up to the nearest ancestor that stays); `lib/ops.test.ts`, `lib/trash.test.ts`.
- [x] 1.2 `lib/projectsTrash.ts`: the plan (sub-projects down to a shared one, open tasks), Move to Trash and Restore as one batch with Undo; `lib/projectsTrash.test.ts`.
- [x] 1.3 The selection bar's Move to Trash and Restore, the Archived tab's selection, Select all; `app/projectsView.test.tsx`, `app/archivedProjects.test.tsx`.
- [x] 1.4 Messages in every shipped language (`make i18n-check`), `docs/all-projects.md`, `docs/archived-projects.md`, changelog fragment; `make docs`.
