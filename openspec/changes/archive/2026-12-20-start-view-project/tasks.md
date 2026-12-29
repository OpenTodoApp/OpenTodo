## 1. Start view

- [x] 1.1 `StartView` gains `project:<id>`; `resolveStartView` opens it as a list, falls back with the notice when deleted or archived, quietly in another workspace (`openableList` shared with Last used) (vitest `src/lib/views.test.ts` "opens a project start view")
- [x] 1.2 Settings lists the workspace's open projects, sub-projects indented (vitest `src/app/preferencesPanels.test.tsx` "a project, sub-projects indented")

## 2. Check

- [x] 2.1 vitest, `npm run build`, bundle budget, `make openspec-validate`, `make docs-check`
