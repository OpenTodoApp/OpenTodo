## 1. See the app (first pull request)

- [x] 1.1 `scripts/preview.mjs` and `make preview`: the built server on 127.0.0.1:8090 seeded by `scripts/ux-audit/seed.mjs`, `preview/state.json` written; verified by `make preview` answering and signing in as ada@example.com
- [x] 1.2 `scripts/shot.mjs` and `make shots` over `layout-screens.mjs`, with `screen:overlay`, paths, `WIDTHS`, `THEMES`, `FULL`, `LIST`; verified by `make shots SCREENS=today,inbox:task-detail` writing 8 PNGs
- [x] 1.3 `.claude/skills/ui/SKILL.md` and `.claude/agents/ui-reviewer.md`; the bar in `AGENTS.md`; the loop in `AGENTS.md` and `docs/contributing/tests-and-checks.md`; verified by `make docs-check`
- [x] 1.4 `UX-AUDIT.md` and `UX-EXPLORATION.md` moved into `openspec/changes/archive/2026-10-16-ux-overhaul/`; `layout-report-a/b/c` removed and `/layout-report*/`, `/preview/`, `/shots/` ignored; verified by `make repo-check`
- [ ] 1.5 `.claude/settings.json` allows `make build`, `make preview`, `make shots *`, `make storybook`, `make ui-check` (a maintainer's edit); verified by an agent session running the loop without prompts

## 2. One harness

- [x] 2.1 `scripts/lib/harness.mjs` (D3) with tests; `scripts/ux-audit/playwright.mjs` folded in; verified by `node --test scripts/lib`
- [x] 2.2 Move `ux-audit/tour.mjs`, `settings-heights.mjs`, `keyboard-flows.mjs`, `e2e-layout.mjs`, `e2e-safe-area.mjs` to the harness, starting their own server; the Makefile shell loops of `layout-check` and `safe-area-check` removed; verified by `make layout-check ENGINES=chromium`, `make safe-area-check`, `make ux-audit ONLY=today`
- [x] 2.3 Move `e2e.sh` and the `e2e-*.mjs` flows, `perf/run.mjs`, `perf/a11y-list.mjs`, `assistant-eval/run.mjs`; verified by `make e2e`, `make perf`, `make assistant-eval`
  - Verified in a cloud session: every `e2e-*.mjs` flow passes; `assistant-eval` with `ASSISTANT_EVAL_FAKE=1` (9 of 9); `perf/run.mjs` starts on the perfseed fixture and measures (`PERF_ONLY=cold-start`), `perf/a11y-list.mjs` passes. The full `make perf` budgets were not run.
  - Still on their own server code, to be replaced by 4.1 or untouched for lack of a way to check them here: `screens.mjs`, `docs-screenshots.mjs`, `screenshots.mjs`, `demo-gif.mjs`, `e2e-docs.mjs`, `e2e-signed.mjs`, `ui-check/serve.mjs`, `brand-icons.mjs`, `coolify-template-check.mjs` and the shell scripts `cli-smoke.sh`, `ios-walkthrough.sh`, `caldav-clients/run.sh`, `release/upgrade-fixture.sh`.
- [x] 2.4 One Playwright version file read by the Makefile and every workflow; verified by `make repo-check` failing on a second pin

## 3. One seed

- [ ] 3.1 One JSON fixture for the realistic account, read by `scripts/ux-audit/seed.mjs` and `internal/demo/seed.go` (D4); verified by `go test ./internal/demo` and `make layout-check ENGINES=chromium`
  - Not started: `internal/demo/seed.go` is a different account (the website's "Home renovation" and "Q4 launch" data, written as ops from tables) from the audit seed (long names and edge cases written through REST). One fixture means choosing one account and porting the Go demo to read it, which changes the public demo and every docs image; it needs its own decision and pull request.
- [ ] 3.2 The inline seed of `scripts/screenshots.mjs` and the one-off setups in the e2e flows replaced by the fixture where it covers them; verified by `make e2e`
  - Not started: the seed of `screenshots.mjs` is the website's marketing account (the same data as `internal/demo/seed.go`), not the audit's stress fixture; switching it to `ux-audit/seed.mjs` would change every website screenshot, which this change keeps out of scope. It waits for 3.1. The e2e flows' setups each make the one state their flow checks, which the audit account does not have.

## 4. One shot script

- [ ] 4.1 `scripts/shot.mjs` gains `--set pr|docs|site|store` (D5); `screens.mjs`, `docs-screenshots.mjs`, `screenshots.mjs` deleted; `make screens`, `make docs-screenshots` and `make site-bundle` call it; verified by `make docs-screenshots` producing unchanged images (`same-image.mjs`)
  - Not started: `docs-screenshots.mjs` and `screens.mjs` photograph the Go demo sandbox (`OPENTODO_DEMO=true`) plus a plain server, and `screenshots.mjs` its own seed; `shot.mjs` runs over the preview's audit account. As sets of `shot.mjs` their images would change, so the `same-image.mjs` condition cannot hold before 3.1 gives them one account.

## 5. One rulebook

- [ ] 5.1 `docs/interface-guide.md` "On a phone" rewritten around `web/src/phone`; 44 px touch targets everywhere; verified by `make docs-check`
- [ ] 5.2 `CONTRIBUTING.md` "Code style", `packages.md` "Design" and `openspec/config.yaml` link to the guide and `budget.json` instead of restating them; verified by `make docs-check` and `make openspec-validate`
- [ ] 5.3 The "when line" idea of the archived exploration (`exploration.md` 3.2 E) recorded in `ROADMAP.md` or dropped; verified by `make docs`

## 6. Phone UI under the gates

- [ ] 6.1 Token lint and the ESLint design rules cover `web/src/phone` with a shrinking allow-list; verified by `cd web && npm test -- src/ui/tokens` and `npm run lint`
- [ ] 6.2 `PhoneRow`, `PhoneHeader`, `TodayGlance` use `ListRow`/`Checkbox`, `PageHeader`, `ProgressRing`; the allow-list reaches zero; verified by `make ui-check` and `make shots` before/after at 390 px
- [ ] 6.3 Close the last tasks of `phone-ui-trial`, `phone-all-screens`, `phone-ui-default`, `phone-ui-only` and archive them so `phone-ui` is the full spec; verified by `make openspec-validate`

## 7. Check

- [x] 7.1 The changelog fragment `changelog.d/Changed/ui-workbench.md` is written; verified by `make repo-check`
- [ ] 7.2 `make check` passes after each group
