## 1. Specs

- [x] 1.1 Delta for `custom-views`: an All projects start view, with scenarios for opening on it, a deep link and an unknown value. Verified by `make openspec-validate`.

## 2. Start view

- [x] 2.1 `web/src/lib/views.ts`: `projects` is a built-in start view. Verified by `web/src/lib/views.test.ts` (it resolves to the Projects page; an unknown value resolves to the Inbox without a notice and is kept).
- [x] 2.2 Launch opens the Projects page at the root and a deep link keeps its page. Verified by `web/src/app/startViewLastUsed.test.tsx`.

- [x] 2.3 Opened by the launch, the Projects page does not focus its find field; opened from the sidebar it does (design D7). Verified by `web/src/app/startViewLastUsed.test.tsx`.

## 3. Settings, docs

- [x] 3.1 "All projects" in the Built-in group of the Start view select; an unknown value shows as the Inbox. Verified by `web/src/app/preferencesPanels.test.tsx`.
- [x] 3.2 The label reuses the existing "All projects" string in every catalog. Verified by `make i18n-check`.
- [x] 3.3 `docs/views.md`; changelog fragment `changelog.d/Added/start-view-all-projects.md`. Verified by `make docs` and `make docs-check`.

## 4. Check

- [x] 4.1 `npm run lint`, `npm run typecheck`, the vitest files above, `make i18n-check`, `make docs-check`, `make openspec-validate`.
