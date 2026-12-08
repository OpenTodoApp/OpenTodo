# Tasks

## 1. Groups

- [x] 1.1 Each decision in `TriageView.tsx` carries its group; `TriageBar.tsx` from 768 px renders four named `role="group"` toolbars in the order When, Where, Done, walk, with a wider gap between groups than inside them, wrapping by group, the walk last (design D1, D2). Verify: `npx vitest run src/app/triageView.test.tsx` with "The row at 1280 px" (order and group names), "Screen reader" (Move in the group Where), "Keys unchanged"; its existing tests pass, with only the order assertions of the wide row updated, and "The bar at 390 px" unchanged. Done: 35 tests pass; the wide order assertion is the only existing one changed.
- [x] 1.2 Wrapping and RTL. Verify: in Chromium on the seeded preview at 768 px in German and in Arabic the row wraps between groups and never sideways, and mirrors; `ONLY=triage ENGINES=chromium node scripts/e2e-layout.mjs` prints `LAYOUT OK`. Done: measured in Chromium on the seeded preview (de-DE at 768 and 1024 px, ar at 768 px): no group split across lines, no sideways scroll, RTL mirrored; `LAYOUT OK`.

## 2. The card's subtasks

- [x] 2.1 The card lists up to five open subtasks under the notes, then "and N more", read-only, from local rows (D3). Verify: tests in `triageView.test.tsx` "Two open subtasks", "Many subtasks", "No subtasks", "Added elsewhere"; the live region's announcement test passes unchanged. Done: a faint bullet instead of a circle, so nothing looks tickable (review finding); each line `dir="auto"`.
- [x] 2.2 The plural string. Verify: `node scripts/i18n/extract.mjs --write` and `node scripts/i18n-check.mjs`. Done: reuses the existing "and {n} more"; no new string. `i18n-check: ok`.

## 3. Stories, docs and checks

- [x] 3.1 Stories `TaskWithNotes` and `FullInbox` show the groups; new `WithSubtasks` in `web/src/app/triage.stories.tsx`. Verify: `make ui-lint`; looked at in light, dark and RTL at 1280 and 768 px. Done: `WithSubtasks`; `TaskWithNotes` and `FullInbox` show the groups without change; `make ui-lint` ok.
- [x] 3.2 `docs/process-the-inbox.md` (the groups, the subtasks on the card; `docs/images/triage-*.webp` regenerated with `make docs-screenshots`). Verify: `make docs` and `make docs-check`. Done: `make docs` and `make docs-check` ok (the page trimmed back under 600 words).
- [x] 3.3 Shots before and after: `make shots SCREENS=triage WIDTHS=1280,768,390` in light and dark; an independent look with the `ui-reviewer` agent. Verify: its findings fixed or recorded here. Done. The ui-reviewer's findings:
  - Fixed: the walk floated alone at the end of a second line and the hairlines showed on some boundaries only, because with every key printed the row wraps at every desktop width (1280 px with the sidebar: about 1200 px of buttons in about 970). The hairlines and `ms-auto` are gone; a `gap-x-6` between groups keeps one left edge (design D2 updated, and the 1280 px scenario now says the walk goes to the next line when it does not fit).
  - Fixed: the subtasks' empty circles looked like checkboxes (a bullet now); Open was a ghost button beside two secondary ones (secondary now); subtasks in an RTL card took the card's edge (`dir="auto"`).
  - Kept: every decision prints its key as a badge. The review cites interface guide rule 5, but `inbox-triage` requires "Every decision SHALL be a visible button with its key" on this keyboard-first screen; changing that is its own change.
  - Recorded, already on main and outside this change: a reminder card covers the pinned phone bar at 390 px; a one-line title leaves a taller gap above the notes than a wrapped one; the card's outline in dark is louder than the Today button.
- [ ] 3.4 `npm test` and `npm run build` in `web/`, `node scripts/bundle-budget.mjs`, `make ui-lint`, `make check`. Verify: all pass.
- [x] 3.5 Changelog fragment `changelog.d/Changed/triage-decision-groups.md` and a row in ROADMAP.md under "UX polish (2026-11 feedback)". Verify: `node --test scripts/repo-checks.test.mjs`. Done: repo checks 133 pass.

## Workflow follow-up

- Land after `phone-triage` so the wide and phone bars share one list of decisions.
- Archive with `/opsx:archive` after the pull request merges; `openspec validate --all --strict` passes after archiving.
