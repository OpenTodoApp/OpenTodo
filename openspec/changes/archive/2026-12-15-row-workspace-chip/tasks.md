## 1. Workspace on rows

- [x] 1.1 `+workspace` in a view's `hidden_props` shows the property; absent hides it; read and write in lib/views and the New view page (vitest `src/lib/views.test.ts`)
- [x] 1.2 The API accepts `+workspace` in `hidden_props` (`go test ./internal/httpapi -run View`)
- [x] 1.3 Show on rows offers Workspace, off by default, with more than one workspace; a row shows the workspace's name when on (vitest `src/app/views/rowWorkspace.test.tsx`, `src/phone/rowModel.test.tsx`)

## 2. Check

- [x] 2.1 `npm test` and `npm run build` in web/, `make i18n-check`, `make bundle-budget`, `make openspec-validate`, `make docs-check`
