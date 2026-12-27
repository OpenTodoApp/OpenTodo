## 1. Data

- [x] 1.1 `task_fields` in the op schema — `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, `go test ./internal/sync`
- [x] 1.2 `taskFieldsOf(row)` reads the layout with the fallbacks of D1; `storeTaskFields`, a move and Reset — `npx vitest run src/lib/taskFields.test.ts`

## 2. Surfaces

- [x] 2.1 Side panel: Always parts, Hidden left out of Add, order of parts and lines — `npx vitest run src/app/task-detail/taskFields.test.tsx`
- [x] 2.2 Task page and phone task page follow the layout — same test
- [x] 2.3 Customise fields… at the end of Add opens the Fields card — same test

## 3. Settings

- [x] 3.1 Settings → Appearance → Layout → Task details → Fields, with its story — `npx vitest run src/app/taskFieldsSettings.test.tsx`, `make shots` at 1280 and 390 px light and dark

## 4. Records

- [x] 4.1 Guide in `docs/`, decision in `docs/design-decisions.md`, changelog fragment `changelog.d/Added/task-fields.md`, `make check`
