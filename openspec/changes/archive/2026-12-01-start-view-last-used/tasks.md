## 1. Specs

- [x] 1.1 Delta for `custom-views`: a Last used start view, with scenarios for the last list, a task page, a deleted project, a deep link and workspaces. Verified by `make openspec-validate`.

## 2. Remembering and reopening

- [x] 2.1 `web/src/lib/lastList.ts`: `listOf`, `rememberList` (one queue, an entity's own workspace), `holdLastList`, `lastList` with the fallback of design D4. Verified by `web/src/lib/lastList.test.ts`.
- [x] 2.2 `web/src/lib/views.ts`: the `last` start view resolves to the last list, else the Inbox without a notice. Verified by `web/src/lib/lastList.test.ts` and `web/src/lib/views.test.ts`.
- [x] 2.3 `web/src/app/startView.ts`, `Shell.tsx`, `workspaceNav.ts`: open the last list at launch, remember each route after the launch read, record a kept page on a workspace switch. Verified by `web/src/app/startViewLastUsed.test.tsx` (the last list reopens, a task page keeps its list, a gone list falls back quietly, a deep link and a notification tap win).

## 3. Settings, docs, strings

- [x] 3.1 "Last used" in the Start view select. Verified by `web/src/app/preferencesPanels.test.tsx`.
- [x] 3.2 The string in every catalog. Verified by `make i18n-check`.
- [x] 3.3 `docs/views.md`, `docs/sync.md`; changelog fragment `changelog.d/Added/start-view-last-used.md`. Verified by `make docs` and `make docs-check`.

## 4. Check

- [x] 4.1 `npm run lint` (with knip), `npm run typecheck`, the vitest files above, `make ui-lint`, `make bundle-budget`, `make docs-check`, `make openspec-validate`.
