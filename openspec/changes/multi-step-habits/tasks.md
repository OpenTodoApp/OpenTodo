# Tasks

## 1. Data model

- [ ] 1.1 Add the kind `kHabitSteps` to `internal/sync/kinds.go` (at most 20 `{id, text}`, unique ids, text 1 to 140 characters on one line, or an encrypted account's ciphertext string) with its check in `kindChecks`; verify `go test ./internal/sync -run TestKinds`
- [ ] 1.2 Declare `task.habit_steps` (`Content: true`, default `[]`) and `habit_tally.step` (default `""`) in `internal/sync/ops.go`, folding the comment into the habit-targets comments so the file stays at or under 1100 lines; run `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema` and verify `wc -l internal/sync/ops.go` and the regenerated `internal/e2ee/contentfields.go`
- [ ] 1.3 Make `step` part of a tally's fixed key in `internal/sync/habittally.go` (never changes after creation); verify a sync test that refuses a changed step and converges two devices' check and uncheck of one mark (`go test ./internal/sync`)
- [ ] 1.4 Add `habit_steps` and the tally `step` to the web types, the Dexie schema (no new table) and `web/src/lib/e2ee.ts` content handling; verify `npm test` in web/

## 2. Calculation

- [ ] 2.1 In `web/src/lib/habits.ts` and `internal/habits`: amounts sum only tallies without a step; a day with no record and a live mark is partial (tiny); a done day reads every step checked; the share over current steps; a habit with an amount ignores its steps. Add vectors (partial keeps a streak, a mark of a removed step, steps on a target habit, amount wins over steps) to `habits.vectors.json`; verify `npm test` and `go test ./internal/habits` run every vector

## 3. Actions

- [ ] 3.1 Add `checkStep(seriesId, date, stepId, checked)` to `web/src/lib/habitActions.ts`: writes the mark, checks the day in when the last current step is checked and takes it back (marking the other steps) when a step of a done day is unchecked, all in one batch with one Undo; `checkIn` on a multi-step habit checks the next open step; verify unit tests for "The last step checks the day in" and "Taking a step back on a done day" (`npm test`)
- [ ] 3.2 Confirm a reminder's Done (#2528, `applyReminderAction`) checks a multi-step habit's whole day in; verify a test in `habitReminders.test.ts`

## 4. Screen

- [ ] 4.1 Add Steps to the habit form's Add menu in `HabitForm.tsx`: rows with rename, remove, drag and Alt+Up/Alt+Down on the handle, hiding Amount while steps exist; verify component tests for creating the dishwasher habit and reordering, and the shortcut registry test
- [ ] 4.2 Show today's steps as a checklist on the habit's page (desktop and the phone sheet) and a past day's marks read-only; verify component tests and stories in light and dark at 1280 and 390 px (`make shots`)
- [ ] 4.3 Fill the day mark by the share with "N of M" and name it for the next step in Today's cards, the week board and `PhoneHabits.tsx`; verify the "Ring in Today" test, `budget.test.tsx` and `make ui-check`
- [ ] 4.4 Add the new strings to every catalogue in `web/src/locales`; verify `npm test` (catalogue completeness) and `npm run build` in web/

## 5. Tools, route and CLI

- [ ] 5.1 Carry `steps` and per-day `steps_done` in `list_habits`, `get_habit` and the habits route (`internal/agenttools/read_habits.go`, `internal/httpapi/habits.go`); verify `go test ./internal/agenttools ./internal/httpapi`
- [ ] 5.2 Accept `step` with `state` in `log_habit` and `POST /api/v1/habits/{id}/log` (`write_habits.go`), with 400 `invalid_input` and 409 `encryption_enabled`; accept `habit_steps` in `create_tasks` and `update_tasks`; verify tests for every scenario of "Steps in tools, routes and the CLI", including 401 and 403
- [ ] 5.3 Add `--step` and `--clear` to `ot habits log` and today's steps to `ot habits show`; verify `go test ./cmd/ot/...`
- [ ] 5.4 Update the API description and the v1 surface snapshot; verify `go test ./...`

## 6. Docs and Academy

- [ ] 6.1 Update `docs/habits.md` (Steps in Start a habit, checking steps, the ring), `docs/habit-days.md` (partial days from steps), `docs/habits-elsewhere.md` and `docs/api.md` (`step`), `docs/e2ee.md` (`habit_steps` among the encrypted fields) and `docs/cli.md`; run `make docs` and `make docs-check`
- [ ] 6.2 Update the Academy's running-habit idea in the website repository with steps (separate pull request, linked from this one)
- [ ] 6.3 Add `changelog.d/Added/multi-step-habits.md` and the row in `ROADMAP.md`'s Habits area; run `make docs`

## 7. Finish

- [ ] 7.1 Run `make check`; attach before/after shots of the habit form, the habit page and Today at 1280 and 390 px in light and dark to the pull request
- [ ] 7.2 Archive with `npx @fission-ai/openspec@1.13.2 archive multi-step-habits --yes` and verify `npx @fission-ai/openspec@1.13.2 validate --all --strict`
