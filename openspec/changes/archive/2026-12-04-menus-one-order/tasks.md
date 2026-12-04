## 1. One order

- [x] 1.1 `web/src/app/menus/objectMenu.tsx`: `objectMenu`, `renameItem`, `moveItems`, `appearanceItem` and `ColourChoice`; verified by `npx vitest run src/app/sectionMenu.test.tsx src/app/viewMenu.test.ts`
- [x] 1.2 The project menu (header, sidebar, All projects row, palette) in the one order, with Appearance… and without the dot row or the "Assistant" heading; verified by `npx vitest run src/app/sidebarAppearance.test.tsx src/app/projectIcon.test.tsx src/app/palette/registry.test.tsx`
- [x] 1.3 The section menu: Appearance…, moves only where possible; verified by `npx vitest run src/app/sectionMenu.test.tsx`
- [x] 1.4 The label menu: Appearance… in place of Edit…, the edit panel removed, Merge into… in the normal colour, Print… before Delete; verified by `npx vitest run src/app/labelsView.test.tsx`
- [x] 1.5 The view menu: Appearance…, "Make a routine" (also in the column Rule dialog), Print… before Delete; verified by `npx vitest run src/app/viewMenu.test.ts src/app/viewMenuSites.test.tsx src/app/viewIcon.test.tsx`
- [x] 1.6 A pinned note's menu uses the same moves; verified by `npm test` in web/

## 2. Phone and the Views page

- [x] 2.1 Layout as one submenu item on a phone and on mid-size touch screens; the quick filters only under Filter… where it is offered; verified by `npx vitest run src/phone/phoneLists.test.tsx src/app/budget.test.tsx`
- [x] 2.2 Views page rows without the query, the panel count and the Pin button; verified by `make shots SCREENS=views` before and after

## 3. Words, docs and checks

- [x] 3.1 Locale catalogs: 14 strings removed, "Make a routine" in every catalog; verified by `make i18n-check`
- [x] 3.2 Docs: `manage-labels.md`, `saved-views.md`, `automations.md`, `projects.md`, `interface-guide.md`; verified by `make docs && make docs-check`
- [x] 3.3 The layout check's overlays: `label-appearance` and `project-appearance` in place of `label-edit`; verified by `make shots SCREENS=project:project-appearance,labels:label-appearance`
- [x] 3.4 `make check` parts run locally (typecheck, lint, full `npm test`, ui-lint, i18n-check, docs-check, openspec-validate, repo-check) and the visual baselines of the changed stories in CI (`ui-baselines`)
