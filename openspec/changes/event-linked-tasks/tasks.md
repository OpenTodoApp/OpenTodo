# Tasks

Verify backend tasks with `go test ./internal/... -count=1`; frontend tasks with `TZ=UTC npx vitest run <area>`, `npx tsc -p tsconfig.json --noEmit` and `npm run build` in `web/`.

## 1. Server: data (design D1, D2)

- [x] 1.1 Op schema: `task.event_link` (nullable string) and `task.event_at` (new kind `kEventAt`); `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`. Verify with a kinds test: valid date, valid date-time, "Thursday" rejected.
- [x] 1.2 Migration `calendar_events.repeats`, clearing the subscriptions' validators; `Occurrence.Repeats` from `Expand`; `LinkID`; `EventRow.Link` served. Verify with calfeed tests: a single event keeps its link when it moves, two occurrences of a series have different links, an override keeps its occurrence's link.
- [x] 1.3 Reserved device prefix `event:`. Verify with the devices test (a device cannot write it).

## 2. Server: follower (design D3)

- [x] 2.1 `internal/eventlink`: `Follower.Run(ctx, subscription)` with the shift rules. Verify with unit tests: day shift, time shift, all-day event, dated start, done/deleted/repeating untouched, missing event untouched, second run writes nothing.
- [x] 2.2 `calfeed.Store.Changed` after `Success` (replaced) and `ReplaceManagedEvent`; wired in services for both stores. Verify with an integration test through the feed worker.

## 3. Web (design D4)

- [x] 3.1 Types and helpers (`eventLink.ts`): find the event of a task, link ops, Same day / Day before, unlink. Verify with unit tests.
- [x] 3.2 Event popover: Tasks list and Add task. Verify with a component test.
- [x] 3.3 Task panel Event line; history label. Verify with component tests; strings in every catalog (`node scripts/i18n-check.mjs`).
- [ ] 3.4 Shots of the popover and the panel at 1280 and 390, light and dark (the choice was made on the canvas, design D4).

## 4. Docs and release

- [ ] 4.1 Guide in `docs/` (calendar), `make docs`, changelog fragment `changelog.d/Added/event-linked-tasks.md`.
- [ ] 4.2 `make check`; archive the change.
