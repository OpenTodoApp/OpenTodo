## 1. See the app (first pull request)

- [x] 1.1 `scripts/preview.mjs` and `make preview`: the built server on 127.0.0.1:8090 seeded by `scripts/ux-audit/seed.mjs`, `preview/state.json` written; verified by `make preview` answering and signing in as ada@example.com
- [x] 1.2 `scripts/shot.mjs` and `make shots` over `layout-screens.mjs`, with `screen:overlay`, paths, `WIDTHS`, `THEMES`, `FULL`, `LIST`; verified by `make shots SCREENS=today,inbox:task-detail` writing 8 PNGs
- [x] 1.3 `.claude/skills/ui/SKILL.md` and `.claude/agents/ui-reviewer.md`; the bar in `AGENTS.md`; the loop in `AGENTS.md` and `docs/contributing/tests-and-checks.md`; verified by `make docs-check`
- [x] 1.4 `UX-AUDIT.md` and `UX-EXPLORATION.md` moved into `openspec/changes/archive/2026-10-16-ux-overhaul/`; `layout-report-a/b/c` removed and `/layout-report*/`, `/preview/`, `/shots/` ignored; verified by `make repo-check`
- [ ] 1.5 `.claude/settings.json` allows `make build`, `make preview`, `make shots *`, `make storybook`, `make ui-check` (a maintainer's edit); verified by an agent session running the loop without prompts

## 2. One harness

- [ ] 2.1 `scripts/lib/harness.mjs` (D3) with tests; `scripts/ux-audit/playwright.mjs` folded in; verified by `node --test scripts/lib`
- [ ] 2.2 Move `ux-audit/tour.mjs`, `settings-heights.mjs`, `keyboard-flows.mjs`, `e2e-layout.mjs`, `e2e-safe-area.mjs` to the harness, starting their own server; the Makefile shell loops of `layout-check` and `safe-area-check` removed; verified by `make layout-check ENGINES=chromium`, `make safe-area-check`, `make ux-audit ONLY=today`
- [ ] 2.3 Move `e2e.sh` and the `e2e-*.mjs` flows, `perf/run.mjs`, `perf/a11y-list.mjs`, `assistant-eval/run.mjs`; verified by `make e2e`, `make perf`, `make assistant-eval`
- [ ] 2.4 One Playwright version file read by the Makefile and every workflow; verified by `make repo-check` failing on a second pin

## 3. One seed

- [ ] 3.1 One JSON fixture for the realistic account, read by `scripts/ux-audit/seed.mjs` and `internal/demo/seed.go` (D4); verified by `go test ./internal/demo` and `make layout-check ENGINES=chromium`
- [ ] 3.2 The inline seed of `scripts/screenshots.mjs` and the one-off setups in the e2e flows replaced by the fixture where it covers them; verified by `make e2e`

## 4. One shot script

- [ ] 4.1 `scripts/shot.mjs` gains `--set pr|docs|site|store` (D5); `screens.mjs`, `docs-screenshots.mjs`, `screenshots.mjs` deleted; `make screens`, `make docs-screenshots` and `make site-bundle` call it; verified by `make docs-screenshots` producing unchanged images (`same-image.mjs`)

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
