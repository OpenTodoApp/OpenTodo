# Tasks

## 1. Server placement

- [x] 1.1 Pin how the server places a new child of a shared project (design D1): by the request that first carries it, from that request's `project_id`, in any order, and keeping that scope afterwards. Verify: `go test ./internal/sync -run 'TestNewSharedChildPlacement|TestSharedChildLater' -race -count=1`.

## 2. Client batches

- [x] 2.1 `planBatches` (design D2): whole entities per request, 500 ops soft, 1,000 ops and 2 MB hard (UTF-8 with room for encryption), parents before comments, attachments, time entries and tallies, an entity over either limit split within both with its plain fields first. Verify: `web/src/lib/outboxBatches.test.ts`.
- [x] 2.2 The push loop sends planned batches, planned again after a clock refusal or a re-seed (design D3). Verify: the `sync-batch-groups` tests in `web/src/lib/sync.test.ts` (one request per entity, re-plan after a clock refusal and a re-seed, rows removed or queued between planning and sending, a limit that refuses every request); `npm run typecheck`.

## 3. Docs and checks

- [x] 3.1 `docs/sync.md` client loop, `changelog.d/Fixed/sync-batch-groups.md`. Verify: `make docs`, `make docs-check`, `make openspec-validate`.
- [x] 3.2 Sync suites. Verify: `go vet ./internal/sync/...`, `go test ./internal/sync/... -count=1`, `go test ./internal/sync -run TestConvergenceProperty -count=5`, `cd web && npm test`.
