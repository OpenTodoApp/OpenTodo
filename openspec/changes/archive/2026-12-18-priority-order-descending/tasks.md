## 1. Order by Priority

- [x] 1.1 `orderPatch` (`web/src/app/views/DisplayPanel.tsx`): Priority writes `sort_dir` `desc`, Urgency `asc`; the panel's Order by uses it (vitest `src/app/listDisplayPanel.test.tsx`: Priority starts p1 first, a direction chosen after it stays)
- [x] 1.2 `r o p` (`web/src/app/views/useDisplayKeys.ts`) takes the same starting direction only when the order changes (vitest `src/app/displayKeys.test.tsx`, `src/app/builtinViewOptions.test.tsx`)
- [x] 1.3 Guide pages `docs/group-and-order.md` and `docs/filters.md` say where Priority starts

## 2. Check

- [x] 2.1 `vitest` of the display panel and keys, `npm run build`, `make openspec-validate`, `make docs-check`
