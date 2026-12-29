## 1. Preference and menu

- [x] 1.1 `loadCompletedInPlace` / `saveCompletedInPlace` in `lib/sections.ts`, `useCompletedInPlacePref` in `lib/liveData.ts`; off by default (vitest `src/app/completedInPlace.test.tsx`)
- [x] 1.2 "Keep completed tasks in place" in the Project menu of the list layout while Show completed tasks is on; the string in every catalog (`node scripts/i18n-check.mjs`)

## 2. List

- [x] 2.1 `withCompletedInPlace` adds the project's completed tasks, filtered like open ones, before the tree is built; no Completed group and no section "n completed" while on; board, timeline and reusable lists unchanged (vitest `src/app/completedInPlace.test.tsx`, `src/app/projectCompleted.test.tsx`, `src/app/boardCompleted.test.tsx`)
- [x] 2.2 A sub-project open in place shows its completed tasks in place (vitest `src/app/completedInPlace.test.tsx`, `src/app/subProjects.test.tsx`)

## 3. Docs

- [x] 3.1 `docs/completed-in-projects.md` "Keep them in place"; ROADMAP row; changelog fragment `changelog.d/Added/completed-in-place.md`; `make docs`

## 4. Check

- [x] 4.1 `npm test`, `npm run typecheck`, `npm run lint` in web/, `make i18n-check`, `make openspec-validate`
- [ ] 4.2 `make shots` of a project list with both settings on at 1280 and 390 px, light and dark, before and after Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
