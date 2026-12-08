# Tasks

## 1. Row actions

- [x] 1.1 `RowActionCluster` shows on row hover or when focus is inside the cluster, not on `group-focus-within`; the `[data-in-panel]` rule in `index.css` keeps only its hover part (design D1). Verify: `npx vitest run src/app/taskRow.test.tsx` with "after j no action is shown; after Tab Edit has focus and the actions are shown", "Shift+Tab back to the open control hides them"; `src/app/inboxSplit.test.tsx` with "The cursor beside the docked task"; `src/app/task-list/rowEditAction.test.tsx` and `revealRow.test.ts` pass with only their reveal-on-focus expectations updated.
- [x] 1.2 The hidden-but-focusable rules of the interface audit. Verify: `make ux-audit ONLY=inbox,today,project` passes, with `scripts/ux-audit/focus-exempt.json` unchanged or its change explained in the pull request.
  Done 2026-12-07 with `node scripts/ux-audit/tour.mjs` (ONLY=inbox,today,project; `make ux-audit` first runs `make web`, whose `tsc` fails on macOS on the `PullToSync` casing clash). 34 findings against 33 on main, `focus-exempt.json` unchanged. The one more is M7 (target size) on the row whose title now reads short: it is one line tall like every other one-line row, which main already reports the same way ("Buy primer", "Water the plants").

## 2. Focus on a row

- [x] 2.1 `[data-row-open]` draws no outline; the row draws an inset 2 px focus ring on its edge when its open control has `:focus-visible` (D2). Verify: a test in `taskRow.test.tsx` "keyboard focus marks the row, not the title"; in Chromium at 1280 px on the seeded preview, `j` in the Inbox shows one ring along the row with the bar inside it, and a click shows no ring.
- [x] 2.2 Contrast pairs for the ring on the selected-row and plain surfaces. Verify: `npm test -- src/ui/tokens` (the pairs in `ui/tokens/pairs.ts`) passes in light and dark.

## 3. Short addresses

- [x] 3.1 `lib/shortAddress.ts` (D3). Verify: `npx vitest run src/lib/shortAddress.test.ts` for host only, `www.`, one segment, a long last segment cut at 24 with "…", query and fragment dropped, two addresses in one title, `http`, an address followed by punctuation, an internationalised host, and a title with no address returning itself.
- [x] 3.2 `RowTitle` renders the short text, the full title as tooltip and `aria-description` (D3). Verify: tests in `taskRow.test.tsx` "A long address", "Host only", "Editing shows the address" (saving unchanged writes no op), "Screen reader"; the search scenario as a test in the search tests.

## 4. Stories, docs and checks

- [x] 4.1 Stories `Selected` and `ActionsRevealed` updated, new `AddressTitle` in `web/src/app/taskRow.stories.tsx`. Verify: `make ui-lint`; looked at in light, dark and RTL.
  `make ui-lint` passes; light and dark seen in the shots. Not yet looked at in Storybook in RTL.
  - Looked at in Arabic on the seeded preview, Inbox at 1280 in light and dark (2026-12-08): the keyboard ring, the selected row's marker on the inline start, the hover actions on the inline end and a shortened address all mirror.
- [x] 4.2 `docs/interface-guide.md` (rows: when the actions show, the row's focus ring, short addresses). Verify: `make docs` and `make docs-check`.
- [x] 4.3 Shots before and after: `make shots SCREENS=inbox,inbox:task-detail,today WIDTHS=1280,1024,390` in light and dark; an independent look with the `ui-reviewer` agent. Verify: its findings fixed or recorded here.
  Done 2026-12-07 with one independent review of the shots at 1280, 1024 and 390 px. Fixed: the phone row shortens the address too, with the full title as its description, and its title breaks a long word (review 1); a tooltip wraps a title with no break points inside its box (review 2); the selected bar sits 3 px inside the ring, off the checkbox (review 5). Recorded, not changed:
  - The 24-character cut of the last segment even with room to spare is the spec's own scenario "A long address" (review 3).
  - In a tree list, Tab from the cursor indents, as the shortcut registry already says (review 4; design, Risks).
  - Row surfaces wider than the hairlines, the dark ring's weight (the `focus` token, held by the contrast pairs), and the origin chip's lone icon on a narrow row are older than this change (review 6–8).
- [x] 4.4 Accessibility: `A11Y_ONLY=1 node scripts/ux-audit/tour.mjs` on the Inbox and Today (focus visible, label in name). Verify: no new finding.
- [x] 4.5 `npm test` and `npm run build` in `web/`, `make ui-lint`, `make check`. Verify: all pass.
  - The full `npm test`, `npm run build`, `make ui-lint` and `make check` passed in CI on #2665 before it merged (2026-12-08).
- [x] 4.6 Changelog fragment `changelog.d/Fixed/inbox-row-polish.md` and a row in ROADMAP.md under "UX polish (2026-11 feedback)". Verify: `node --test scripts/repo-checks.test.mjs`.

## Workflow follow-up

- Archive with `/opsx:archive` after the pull request merges; `openspec validate --all --strict` passes after archiving.
