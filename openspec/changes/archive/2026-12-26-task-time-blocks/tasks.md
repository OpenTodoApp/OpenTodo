# Tasks

## 1. Data

- [x] 1.1 `time_blocks` in `internal/sync/ops.go` `Schema` with kind `time_blocks` (`kinds.go`, `kindnames.go`, limits in `time_blocks.go`), regenerated op schema; verify `go test ./internal/sync/...` and `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`
- [x] 1.2 `web/src/lib/timeBlocks.ts` (reading) and `timeBlockEdits.ts` (changing, outside the first load): all blocks of a task, normalising (D2), add, move, resize, remove, completion (D5), planned total; verify `npx vitest run src/lib/timeBlocks.test.ts`

## 2. Calendar

- [x] 2.1 Blocks in `calendarDays` and `dayLoad` (D4), drawn by `DayColumn` with "n of m"; verify `npx vitest run src/app/calendarTimeBlocks.test.tsx`
- [x] 2.2 Move, resize and Alt-drag add for blocks, with Undo (D3, D6); verify the same test
- [x] 2.3 Completion removes blocks not started (D5); verify `npx vitest run src/lib/timeBlocks.test.ts src/app/calendarTimeBlocks.test.tsx`

## 3. Task panel

- [x] 3.1 The Time blocks section and Add a block (D6), phone and computer; verify `npx vitest run src/app/task-detail/timeBlocksLine.test.tsx` and shots at 1280 and 390 px, light and dark

## 4. Close

- [x] 4.1 Row estimate shows the planned total; guide `docs/` page on time blocking; changelog fragment `changelog.d/Added/task-time-blocks.md`; `make check`; `npx @fission-ai/openspec@1.14.0 validate --all --strict`
