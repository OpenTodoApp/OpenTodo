## 1. Tokens and template

- [x] 1.1 The five `page-*` spacing tokens in `index.css`, the gutter 1.5 rem from 48 rem; `pageRhythm.test.tsx` reads them
- [x] 1.2 `PageBody` and `PageHeader` use them: the gutter, `pt-page-top` in the sticky header at `top-0`, the 40 px row, `mb-page-gap`; the day head's top row and its 16 px end; `pageRhythm.test.tsx`
- [x] 1.3 The list wrapper, the routine editor's phone action bar, the Process the Inbox bar, the loading screen, the task page, the routine editor, Settings (header, pane, page column), the notes graph and the sticky quick add use the tokens; the source check in `pageRhythm.test.tsx` (`.ts` and `.tsx`) fails on hand-set page padding and gutter bleeds; Settings' pane is 240 px, checked in English (whole) and German ("Ende-zu-Ende-Verschlüsselung" cut as on main)

## 2. Display mode

- [x] 2.1 Display mode is an item of the Today and Upcoming header menus, not a header button; `displayEntries.test.tsx`

## 3. Check

- [x] 3.1 Every page measured and captured at 1280 px light and dark and 390 px before and after (`audit.mjs` in the session scratchpad); `npm test` on `src/ui`, `src/app`, `src/phone`; `npm run typecheck`, `npm run lint`, `npm run build`
- [x] 3.2 Docs (interface guide, display mode guide), changelog fragment, `make docs`, `make docs-check`, `make openspec-validate`
- [x] 3.3 UI baselines regenerated from the UI baselines workflow
