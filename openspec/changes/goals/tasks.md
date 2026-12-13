# Tasks

## 1. Op schema, storage, and HTTP API

- [x] 1.1 Add `user_prefs.goals`, `goal`, `goal_link`, and `goal_metric_entry` to `internal/sync/ops.go` (personal scope, additive, `Content: true` on `title`, `metric_unit`, `note`), regenerate `web/src/generated/opSchema.ts` with `UPDATE_OP_SCHEMA=1 go test ./internal/sync -run TestGeneratedOpSchema`, and add sync/convergence tests. Verify: `go test ./...`.
- [x] 1.2 Add SQLite tables, projections, JSON export/restore inclusion, and E2EE coverage for goals, links, and metric entries. Verify: `go test ./...`.
- [x] 1.3 Add `internal/httpapi/goals.go` routes (`GET/POST /api/v1/goals`, `PATCH/DELETE /api/v1/goals/{id}`, metric entry routes) through `routes.handle(..., signedIn, ...)` writing via `ApplyStrict` + `NotifyApplied`, with auth and validation error tests (e.g. `target_date < start_date` returns `400`). Verify: `go test ./...`.

## 2. Client storage, scoring engine, and switch

- [x] 2.1 Add `goals`, `goal_links`, and `goal_metric_entries` Dexie tables, outbox/sync wiring, and `web/src/lib/goalPrefs.ts` (`useGoalsEnabled`, unknown value preserved). Verify: `npm test` and `npm run build` in `web/`.
- [x] 2.2 Implement `web/src/lib/goals.ts` pure scoring engine (habit kept-periods without carry-over, project/label completion share, metric total/latest/running-average, recursive cycle-guarded sub-goals, weighted average capped at 100%, on-pace status, progress-over-time series, and period windowing) plus `web/src/lib/goalActions.ts` (create/edit/delete, link/re-weight, sub-goal date clamping in one batch, log metric entry) with comprehensive unit tests. Verify: `npm test` and `npm run build` in `web/`.
- [x] 2.3 Add the **Goals** switch to **Settings → Account → How you work** (`HowYouWorkSection.tsx`, off by default) with unit tests verifying off-means-off. Verify: `npm test` and `npm run build` in `web/`.

## 3. Goals sidebar space, Goals screen, and Goal page

- [x] 3.1 Add the **Goals** space to the sidebar space switch (`GoalsSidebar.tsx`, lazy-loaded), router (`/goals`, `/goals/:id`), command palette, and non-conflicting keyboard shortcut, shown whenever `user_prefs.goals === 'on'` independently of Habits. Verify: `npm test` and `npm run build` in `web/`.
- [x] 3.2 Build `web/src/app/goals/GoalsScreen.tsx` (active goals with progress, dates, on-pace badge, folded Completed group, empty state), `GoalForm.tsx` (dates, links with weights, optional metric config, sub-goal parent + `counts_towards_parent`, `pinned_to_today`, colour/icon), and Storybook stories. Verify: `npm test` and `npm run build` in `web/`.
- [x] 3.3 Build `web/src/app/goals/GoalPage.tsx` (progress tiles, on-pace indicator, inline SVG progress chart against on-pace line, weighted item breakdown, metric history + log form, sub-goals list, and period switcher: week/month/quarter/year/whole goal) with keyboard accessibility tests and Storybook stories. Verify: `npm test` and `npm run build` in `web/`.
- [x] 3.4 Nest open sub-goals under their parent in `GoalsSidebar.tsx` (`lib/goalTree.ts`), with a chevron and Left/Right to fold a parent, stored per device in the meta key `goals.sidebarFolded` (#2794 item 1). Verify: `npx vitest run src/app/goals/ src/lib/goalTree.test.ts` in `web/`.

## 4. Today and Habits-overview trackers

- [x] 4.1 Add compact pinned-goal trackers to **Today** (`pinned_to_today` opt-in, zero footprint when none pinned or Goals off) with unit tests and Storybook stories. Verify: `npm test` and `npm run build` in `web/`.
- [x] 4.2 Add compact habit-linked goal trackers to **HabitsScreen** (shown only when both Habits and Goals are on and at least one open goal links to a habit) with unit tests and Storybook stories. Verify: `npm test` and `npm run build` in `web/`.

## 5. Documentation and close-out

- [x] 5.1 Write `docs/goals.md`, update `docs/habits.md` and `docs/contributing/packages.md`, and add a changelog fragment in `changelog.d/Added/goals.md`. Verify: `make docs && make docs-check`.
- [x] 5.2 Update the habits spec delta (`specs/habits/spec.md`: empty-state starters, side-panel form, four-tile part of the day, no example chips, daily target step) and `docs/habits.md`, and add the `changelog.d/Changed/habit-form.md` fragment. Verify: `openspec validate goals --strict`, `make docs && make docs-check`.
- [ ] 5.3 Run `make check` and `make bundle-budget` to verify all backend, frontend, lint, and bundle-size gates pass. Verify: `make check && make bundle-budget`.

## 6. After a first day of use (#2794)

- [x] 6.1 Show "Ongoing" for a goal with no target date; give sub-goals a weight (`goal.weight`); let metric entries be logged for an earlier date, edited and removed; make Week, Month and Quarter the calendar period (week from the week start setting) and span the chart's x axis over it. Verify: `npx vitest run src/lib/goals.test.ts` in `web/`.

## Workflow follow-up

- Archive the change with `/opsx:archive` once implemented, reviewed, and shipped.
- Confirm `openspec validate --all --strict` passes after archiving.
