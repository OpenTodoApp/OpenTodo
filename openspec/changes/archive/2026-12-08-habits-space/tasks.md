# Tasks

## 1. The switch

- [x] 1.1 `SegmentedControl`: an optional `icon` per option and `labels="selected"` (unselected options a square icon, the selected one the rest of the row with icon and name and an ellipsis, `aria-label` and a tooltip on every option, the width change immediate with reduced motion) (design D1). Verify: `npx vitest run src/ui/SegmentedControl.test.tsx` with new tests "labels=selected names every option and shows the label on the selected one" and "arrows still move between options"; a story `IconsSelectedLabel` in `web/src/ui/SegmentedControl.stories.tsx` with two and three options in English and German; `make ui-lint`.
- [x] 1.2 `useSpaces()` and `readSpace` in `lib/sidebarSpace.ts`: Tasks, Notes when on, Habits when `useHabitsEnabled()`, none in All workspaces; a stored space that is off reads as Tasks (D3). Verify: `npx vitest run src/app/sidebarSpace.test.tsx` with "a stored habits space reads as Tasks while Habits is off" and "spaceOfView maps habits to Habits"; its existing tests pass, with "the two halves are equal columns" rewritten to "the switch fills the row in every space".
- [x] 1.3 `SpaceSwitch.tsx` builds its options from `useSpaces()` with icons, renders nothing under two spaces, and stacks one icon per space in the rail (D1, D2). Verify: tests in `sidebarSpace.test.tsx`: "Notes and Habits off: no switch", "Notes off, Habits on: Tasks and Habits", "the rail stacks three named icons".

## 2. The Habits space

- [x] 2.1 `habits/HabitsSidebar.tsx` (lazy): the Habits item, a group per part of the day with open habits, the folded Graduated group; rows with the colour dot, one-line title and today's mark, named with the mark's meaning; no row menu (D5). Verify: new `src/app/habits/habitsSidebar.test.tsx`: "Switch to Habits" and "A check-in on another device" from the spec, "a habit with no occurrence today has no mark", "the row is named 'Read, due today'".
- [x] 2.2 `Sidebar.tsx` draws the Habits space's nav and `HabitsSidebar`; `spaceOfView('habits')` shows it on the Habits screen and a habit's page (D4). Verify: tests "A habit from the sidebar" and "A habit in a task list" in `sidebarSpace.test.tsx`; `node scripts/bundle-budget.mjs` passes with the new lazy chunk.
- [x] 2.3 Offline: the space and the screen from local rows. Verify: the spec's "Offline" scenario as a test with the network mocked to fail.

## 3. Habits out of More

- [x] 3.1 `moreEntriesOf` and `PROMOTABLE` drop `habits`; a stored `habits` promotion is kept and ignored; Appearance → Sidebar has no Habits switch (D6). Verify: `npx vitest run src/app/sidebar.test.tsx` ("More has no Habits entry"), `src/app/appearance.test.tsx` ("A promoted Habits from before": nothing written, no switch), and `src/lib/appearance` tests.
- [x] 3.2 `g` then `Shift+H` opens Habits with the Habits space; the `?` sheet and the keyboard guide say so, generated from the registry. Verify: a test "Into habits" in the go-keys tests; `make docs` and `make docs-check`.

## 4. Docs, stories and checks

- [x] 4.1 Story `HabitsSpace` in `web/src/app/sidebar.stories.tsx`, and `NotesSpace` updated to the icon switch. Verify: `make ui-lint` (story coverage); looked at in Storybook in light, dark and RTL.
  - Looked at in the running preview, which renders the same components (1280 light and dark, German, Arabic, the 390 drawer), not in Storybook itself; `make ui-lint` passes with both stories counted.
- [x] 4.2 `docs/interface-guide.md` (the space switch), `docs/habits.md` ("Open Habits from the space switch"), `docs/notes.md` ("Tasks and Notes in the sidebar" becomes "Spaces in the sidebar"). Verify: `make docs` and `make docs-check`.
- [x] 4.3 Translations: no new string except the habit row's name with its mark ("{habit}, done today", "{habit}, due today"). Verify: `node scripts/i18n/extract.mjs --write` and `node scripts/i18n-check.mjs`.
  - Two more strings changed, both needed: `go.habits`' description now says the sidebar shows your habits (keyboard-shortcuts "Go keys choose the sidebar space"), and How you work's note "Habits is in the sidebar under More." became "Habits has its own space in the sidebar.". All four are translated in the twelve catalogues; i18n-check is complete.
  - Not changed here: "Space", the switch group's accessible name, reads as the keyboard key in Arabic, Russian and Turkish (one shared string); it predates this change.
- [x] 4.4 Shots before and after: `make shots SCREENS=today,notes,habits WIDTHS=1280,768,390` in light and dark, and German; an independent look with the `ui-reviewer` agent. Verify: its findings fixed or recorded here.
  - Recorded, open for the owner (each one argues against a decision in D1 or D5): (1) **Habits** says the same thing three times (the switch, the row, the page title), and the rail shows two leaf icons stacked. Notes does the same on main with notebook-pen, but its row is named "All notes". (2) Today's ring reads as a check-in button, yet the row only opens the habit. (3) The habit list repeats the Habits screen beside it. (4) The unselected icons move when the selected space changes, which is the cost of D1's "selected one takes the rest". (5) The leaf is hard to name without a tooltip, which a phone never shows.
  - Recorded, minor: the switch's tooltip opens down over the first row; in dark the selected segment is quieter than the selected row (SegmentedControl's existing tokens).
  - Outside this change: Arabic phone weekdays on the Habits screen all read "ال" (the abbreviation is sliced instead of using `weekday: 'narrow'`); the Today habit card cuts its title with room to spare; at 768 px the Habits screen's Today tile wraps "0 of 1".
  - German fits ("Gewohnheiten" whole in the same row width), RTL mirrors the order, and the arrows follow reading order.
- [x] 4.5 `npm test` and `npm run build` in `web/`, `make ui-lint`, `make check`. Verify: all pass.
  - The full `npm test` and `make check` ran in CI on #2667 (all checks passed); ticked when the change is archived after the merge, since repo-check refuses an open change with every task ticked. Locally the touched areas' tests (119 files), the build, the bundle budget and `make ui-lint`.
  - The full `npm test`, `npm run build`, `make ui-lint` and `make check` passed in CI on #2667 before it merged (2026-12-08).
- [x] 4.6 Changelog fragment `changelog.d/Changed/habits-space.md` and a row in ROADMAP.md under "Habits area". Verify: `node --test scripts/repo-checks.test.mjs`.

## Workflow follow-up

- Archive with `/opsx:archive` after the pull request merges; `openspec validate --all --strict` passes after archiving.
