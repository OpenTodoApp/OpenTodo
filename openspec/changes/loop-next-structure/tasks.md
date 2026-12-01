## 1. The setting

- [ ] 1.1 `no_next_action` in `internal/sync/ops.go` `Schema`; regenerate with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`
- [ ] 1.2 Rules: `MethodRules.needsNextAction` and `stalled` skip it (web), `WithoutNextAction` skips it (Go); new cases in `internal/digest/testdata/next_action_fixture.json` (vitest `rules.test.ts`, `go test ./internal/digest`)
- [ ] 1.3 REST carries it (`false` when unset) and refuses a non-boolean (`go test ./internal/httpapi`)
- [ ] 1.4 Agent tools: `update_project` accepts it, project output carries it (`go test ./internal/agenttools`)
- [ ] 1.5 Project menu check item, palette command, Undo (vitest `projectMenu.test.ts`, `nextActionSetting.test.tsx`)

## 2. Loop home

- [ ] 2.1 The open move as a card with header, hairline groups and footer row, for every move (vitest `loopHome.test.tsx`)
- [ ] 2.2 Place: two groups with counts, facts per row (`placeFacts`, vitest `rules.test.ts`), Do today, the row menu (vitest `loopHome.test.tsx`)
- [ ] 2.3 Stories: Place open with a stalled project (`loopHome.stories.tsx`)

## 3. Next

- [ ] 3.1 Group bars with counts, the summary line, no header count, the three empty states (vitest `methodViews.test.tsx`)
- [ ] 3.2 Stories: Next with contexts, Next empty (`methodViews.stories.tsx`)

## 4. Docs and checks

- [ ] 4.1 `docs/method/place.md`, `docs/method/places.md`, `docs/method/do.md`, `docs/method/overview.md`, `docs/api.md`; `make docs`, `make docs-check`
- [ ] 4.2 Changelog fragment `changelog.d/Added/loop-next-structure.md`; i18n catalogs (`make i18n-check`)
- [ ] 4.3 `npm test` on touched areas, `npm run typecheck`, `npm run lint`, `go test ./...` for touched packages, `make openspec-validate`, `make repo-check`
