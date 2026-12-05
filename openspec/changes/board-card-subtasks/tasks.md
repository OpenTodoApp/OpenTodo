## 1. Decide

- [ ] 1.1 The maintainer answers the open questions of the pull request (option C alone or with a board-wide default; the cap of 8; a key for the fold; whether the Completed column's cards unfold). Verify: the answers recorded in `design.md`, and this change revised with `/opsx:update` before any code.

## 2. The card

- [ ] 2.1 `web/src/app/TaskRow.tsx`: on a project board's card, the subtask count is a disclosure button (`aria-expanded`, `aria-controls`, "Show subtasks" or "Hide subtasks", the count as its description); boards of saved views and dashboards keep the plain count. Verify: `boardSubtasks.test.tsx` "the count unfolds the card" and "a saved view's card keeps the plain count".
- [ ] 2.2 The checklist under the title: open direct subtasks in manual order, at most 8, then "n more"; a subtask with subtasks shows its own count. Verify: `boardSubtasks.test.tsx` "open subtasks in order" and "eight, then n more".
- [ ] 2.3 The per-device fold (`board-open:<id>`), folded by default and independent of the list's fold. Verify: `boardSubtasks.test.tsx` "folded by default" and "the fold survives a reload and leaves the list alone".

## 3. Acting from the card

- [ ] 3.1 Ticking writes the existing completion through `mutate()`, with the completion feedback, Undo and the offer to complete the parent; disabled when read-only. Verify: `boardSubtasks.test.tsx` "tick from the card offline", "the last open subtask offers the parent" and "a viewer sees disabled checkboxes".
- [ ] 3.2 A subtask's title opens the subtask; a drag from the checklist drags the parent card. Verify: `boardSubtasks.test.tsx` "the title opens the subtask" and `boardSurfaces.test.tsx` "an unfolded card drags whole".
- [ ] 3.3 Only the changed parent's card re-renders. Verify: `boardSubtasks.test.tsx` "a subtask change re-renders one card" (render counts).

## 4. Phone, docs and checks

- [ ] 4.1 44 px targets on a coarse pointer for the disclosure and the checkboxes. Verify: `boardPhone.test.tsx` "card subtask targets".
- [ ] 4.2 `docs/sections-and-boards.md` and `changelog.d/Added/board-card-subtasks.md`. Verify: `make docs` and `make docs-check`.
- [ ] 4.3 `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` in web/; `make bundle-budget`; `openspec validate --all --strict`. Verify: all pass.
- [ ] 4.4 `make preview` and `make shots` of a board with one unfolded card at 1280 and 390 px, light and dark, attached to the pull request. Verify: the shots.
