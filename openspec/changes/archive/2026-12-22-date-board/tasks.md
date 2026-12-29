## 1. Rule and template

- [x] 1.1 The server accepts `due: {in_days}` in an on-drop rule. Verify: `go test ./internal/sync -run Kind`.
- [x] 1.2 Week ahead template, the editor's Day after tomorrow and the rule's words. Verify: `cd web && npx vitest run src/lib/boardTemplates.test.ts`.

## 2. Docs and checks

- [x] 2.1 Docs and changelog fragment `changelog.d/Added/date-board.md`. Verify: `make docs-check`, `make openspec-validate`.
