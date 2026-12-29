## 1. Build

- [x] 1.1 Sum the Number fields over the open rows drawn in the Columns layout and render the Total row (`web/src/app/FieldColumns.tsx`, `web/src/app/task-list/ListGroups.tsx`). Verify: `cd web && npx vitest run src/app/fieldsList.test.tsx`.
- [x] 1.2 Cover the sum, locale formatting, skipped non-numbers, the hidden row, completed exclusion, subtasks and folding in `web/src/app/fieldsList.test.tsx`. Verify: same test file.
- [x] 1.3 Describe the Total row in `docs/custom-fields.md`, add `changelog.d/Added/number-column-totals.md`, and refresh the i18n message sources. Verify: `node scripts/i18n-check.mjs` and `cd web && npm run docs:check`.
- [x] 1.4 A Subtotal row per section while two or more sections hold open rows (#3498). Verify: `cd web && npx vitest run src/app/fieldsList.test.tsx` "Subtotal per section".

## 2. Verify

- [ ] 2.1 Run the full web checks (`npm test`, `npm run typecheck`, targeted eslint), `node scripts/i18n-check.mjs`, `cd web && npm run docs:check`, `make openspec-validate`, and attach 1280 px light and dark shots of the Columns layout. Open: moved to the device list in `mobile/AUDIT.md` when the change was archived (2026-12-29).
