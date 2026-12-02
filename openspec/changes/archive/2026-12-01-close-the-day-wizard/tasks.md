# Tasks

## 1. The wizard look

- [x] 1.1 `ReviewProgress` takes a phase without a name (no phase row) and a `status` callback; `StepCard` takes `secondary`, `titleId` and data hooks. Close the day renders both and `CloseProgress` goes. Verify with the "Walk the three steps", "Past Carry over" and "A day with a focus" tests in `web/src/app/review/closeDay.test.tsx` and the weekly review tests in `review.test.tsx` (`npm test` in web/).
- [x] 1.2 The compact row menu: anchored, as wide as its items, with icons. Verify with the "Mixed decisions" and "Close with carry-over" tests and a 390 px screenshot.

## 2. Undo

- [x] 2.1 The wizard's Undo stack, its button in the step card's header and `close.undo` in the shortcut registry. Verify with "Undo a decision", "Undo All to tomorrow and the first thing" and the shortcut registry tests.
- [x] 2.2 Ticks on What got done reopen and complete through the ordinary path, the row staying in place. Verify with "The first step: unticking a done task".
- [x] 2.3 Undo on Done for today, and the return to the steps when the close is undone from anywhere. Verify with "Undo after closing" and "Undo the close from Ctrl+Z".

## 3. Docs and checks

- [x] 3.1 Close the day in `docs/method/rhythms.md` and the keyboard guide; `changelog.d/Changed/close-the-day-wizard.md`; new strings in every catalog. Verify with `make docs`, `make docs-check` and `make i18n-check`.
- [x] 3.2 `npm run typecheck`, `npm run lint`, `make openspec-validate` and `make repo-check` pass.
