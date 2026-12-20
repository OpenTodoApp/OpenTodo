# Tasks

- [x] 1.1 `task.start_time` with the `nullable_clock` kind in `internal/sync`, the generated op schema, the v1 surface and OpenAPI. Verify: `go test ./internal/sync` (kinds table) and `go test ./internal/httpapi -run 'TestTaskStartTimeREST|TestV1SurfaceIsAdditive|TestOpenAPIDescription'`.
- [x] 1.2 Deferral by time and the start clock (`startClock.ts`, `views.ts`, `taskSnapshot.ts`). Verify: `npx vitest run src/lib/startTime.test.ts src/lib/taskSnapshot.test.ts` in web/.
- [x] 1.3 Clearing the start or parking clears the time; moving the date keeps it. Verify: `startTime.test.ts` "writes (D1)".
- [x] 1.4 The time field in the Start segment, the When line and the row chip. Verify: `whenControl.test.tsx` "Start time", `facets.test.ts` "a start time follows the date".
- [x] 1.5 Docs (`deadlines-and-start-dates.md`, `sync.md`, `api.md`), a changelog fragment, `make docs`. Verify: `make docs-check` passes.
