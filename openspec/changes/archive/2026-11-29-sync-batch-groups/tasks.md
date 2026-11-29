# Tasks

## 1. Server placement

- [x] 1.1 Pin how the server places a new child of a shared project (design D1): split across two requests it lands in the author's personal scope with the rest refused as `scope_change`; in one request, in any order, in the shared project. Verify: `go test ./internal/sync -run 'TestNewSharedChild|TestSharedChildLater' -race -count=1`.

## 2. Client batches

- [x] 2.1 `planBatches` (design D2): whole entities per request, 500 soft and 1,000 hard, projects before their children, an entity over 1,000 split with `project_id` first. Verify: `web/src/lib/outboxBatches.test.ts`.
- [x] 2.2 The push loop sends planned batches, planned again after a refusal or a re-seed (design D3). Verify: the `sync-batch-groups` tests in `web/src/lib/sync.test.ts` fail before the change and pass after; `npx vitest run src/lib/sync.test.ts`; `npm run typecheck`.

## 3. Docs and checks

- [x] 3.1 `docs/sync.md` client loop, `changelog.d/Fixed/sync-batch-groups.md`. Verify: `make docs`, `make docs-check`, `make openspec-validate`.
- [x] 3.2 Sync suites. Verify: `go vet ./internal/sync/...`, `go test ./internal/sync/... -count=1`, `go test ./internal/sync -run TestConvergenceProperty -count=5`, `cd web && npm test`.
