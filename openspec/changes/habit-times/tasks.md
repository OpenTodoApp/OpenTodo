# Tasks

Group 0 comes first. Groups 1 and 3.2 are Go; the rest is web. Verify backend tasks with `go test ./...` and frontend tasks with `npm test` and `npm run build` in `web/`.

## 0. Decisions

- [ ] 0.1 The maintainer answers the open questions of design.md (storage A1 or A2, shared with #2535; the day rule; old habits). Update this change to match before any code.

## 1. Data (design D1, D2)

- [ ] 1.1 `internal/sync`: `habit_times` on task (kind: sorted distinct `HH:MM` list, at most 6) and the `habit_instance` entity in `ops.go`; its resolver in `habitinstance.go` (scope as a tally, immutable `series_id`, `date`, `time`); op schema regenerated (`UPDATE_OP_SCHEMA=1`). Verify with Go tests of the field's shape, the entity's scope and immutable keys, and `go test ./internal/codesize`.
- [ ] 1.2 Web: `habit_times` on `Task`, a `habitInstances` Dexie table (one version), sync of the entity, export and trash. Verify with a `db` test and a sync round-trip test (fake-indexeddb).

## 2. Instances (design D3, D4, D8)

- [ ] 2.1 `web/src/lib/habitInstances.ts` (pure): a day's instances and state, the next pending one, the day's share; planning check-in, tiny, skip, move and Undo, writing the day record in the same batch when every instance is done; a done record reads as every instance done. Verify with unit tests, including two devices writing the same instance id.
- [ ] 2.2 The strict day rule in `habits.ts` and new rows in `habits.vectors.json`; `internal/habits` passes the same vectors unchanged. Verify with `npm test` and `go test ./internal/habits`.
- [ ] 2.3 Actions wired with one Undo each; whole-day Done, Tiny, Skipped and Clear set the instances. Verify with `habitActions` tests.

## 3. Reminders (design D5)

- [ ] 3.1 Form planning of the reminder rows from Times and Remind, reading the setting back, the one-off reminder of a moved instance, and a reminder's Done checking in its instance (`shellActions.ts`). Verify with `habitReminders.test.ts`.
- [ ] 3.2 `internal/push`: the instance check before firing a habit's reminder, recorded as dismissed. Verify with `service_test.go`: done, tiny, skipped, moved, no row.

## 4. Screens (design D6, D7)

- [ ] 4.1 The form: Times and Remind replace Remind me at and Another time; an old habit opens with its reminder times. Verify with a component test.
- [ ] 4.2 Today's card: share fill, "1 of 3", checks in the next instance. Verify with a `TodayStrip` component test.
- [ ] 4.3 Calendar: a block per instance, completed and skipped looks, drag and menu per instance, projections per set time. Verify with a component test and `make ux-audit`.
- [ ] 4.4 Habits screen, habit page and phone: the share-filled partly done day. Verify with component tests at 360 px.

## 5. Docs and release

- [ ] 5.1 `docs/habits.md`, `docs/habit-days.md`, `docs/sync.md`; strings in every catalog (`node scripts/i18n-check.mjs`); `make docs-check`.
- [ ] 5.2 `changelog.d/Added/habit-times.md`; `ROADMAP.md` row.
- [ ] 5.3 Run `make check`; the bundle budget is unchanged.
