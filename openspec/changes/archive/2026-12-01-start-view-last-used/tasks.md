## 1. Specs

- [x] 1.1 Delta for `custom-views`: a Last used start view, with scenarios for the last list, a task page, a deleted project, a deep link, another workspace and nothing recorded without Last used. Verified by `make openspec-validate`.

## 2. Remembering and reopening

- [x] 2.1 `web/src/lib/lastList.ts`: `listOf`, `rememberList` (one list for the device), `lastList` with the fallback of design D4. Verified by `web/src/lib/lastList.test.ts`.
- [x] 2.2 `web/src/lib/views.ts`: the `last` start view resolves to the last list, else the Inbox without a notice. Verified by `web/src/lib/lastList.test.ts` and `web/src/lib/views.test.ts`.
- [x] 2.3 `web/src/app/startView.ts`, `Shell.tsx`: open the last list at launch (a list of a feature switched off falls back), record each list only while Last used is the start view, never the root shown while the launch resolves. Verified by `web/src/app/startViewLastUsed.test.tsx` (the last list reopens, the root is not recorded while a held launch resolves, nothing is recorded without Last used, a task page keeps its list, a gone list and a Calendar switched off fall back quietly, a deep link and a notification tap win).

## 3. Settings, docs, strings

- [x] 3.1 "Last used" first in the Start view select, above its groups. Verified by `web/src/app/preferencesPanels.test.tsx`.
- [x] 3.2 The string in every catalog. Verified by `make i18n-check`.
- [x] 3.3 `docs/views.md`, `docs/sync.md`; changelog fragment `changelog.d/Added/start-view-last-used.md`. Verified by `make docs` and `make docs-check`.

## 4. Check

- [x] 4.1 `npm run lint` (with knip), `npm run typecheck`, the vitest files above, `make ui-lint`, `make bundle-budget`, `make i18n-check`, `make repo-check`, `make docs-check`, `make openspec-validate`.
