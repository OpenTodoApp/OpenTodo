# Design

## Context

- A project's board renders each column's top-level open tasks as cards through `TaskRow` in its `card` shape (`task-list-presentation` "One row on the board, in Plan and in the review screens"). Subtasks are never cards on a project board; a parent's card leads its property row with the subtask count, a 12 px ring and "done/total" (`subtasks` "Parent progress"), computed from local data.
- In a list, a parent's subtasks are rows under it, folded and unfolded per device (`subtasks` "Nested display in lists"), with → and ← on the selected row. On a board → and ← (and `l`, `h`) move between columns, and `Shift+→`/`Shift+←` move the card to another section.
- An expanded list row can already show a task's subtasks with checkboxes and tick them in place (`task-list-presentation` "Expanded rows"); board cards never expand. The task panel's `Subtasks` is the full editor.
- Saved views in the Board layout list matching subtasks flat, as their own cards with a breadcrumb.
- The issue asks for a board-wide view option with a per-card override. The bar for this repository is no setting unless it is needed (AGENTS.md "The bar"; interface guide, "Chrome above content").

## Options

**A. Subtasks as cards of their own** (issue #898 part 2). Each subtask is a card in its section's column, with its parent named. It answers more than #2067 asks, and it forces the questions the maintainer held back: which column a subtask belongs to when its section differs from its parent's, what dragging a parent does to its subtask cards, how a column counts. Not chosen here; it stays with #898.

**B. A board option "Subtasks on cards", always unfolded.** A switch in the board's page menu, stored per person per project like "Show notes on cards" (`card_notes`): one more project preference field, an op and a sync rule. Every parent card on the board grows by its open subtasks. Long columns get longer on every board where it is on, and it is a setting someone has to find before the feature exists for them.

**C. The count becomes the toggle, per card, per device.** No setting. Each card is folded until the person unfolds it with the count it already shows; the choice is remembered on the device, like a list's fold. A board looks as it does today, and the one card someone cares about opens in place.

**D. B and C together** (the issue as written): a board default plus a per-card override. Two layers of state, a synced default and a device override, and a rule for which wins. The most flexible and the hardest to explain.

## Decisions

**D1. Option C.** The count on a card already says "this card has subtasks"; making it the control adds no chrome and no setting, keeps the card's default properties unchanged (the count was already one of them), and leaves every board exactly as it is until someone asks for more on one card. If, in use, people unfold every card of a board, a board-wide default (option B) can be added on top of C later without changing C. Fold state is device state, like the list's tree: neither an op nor synced, and nothing is written on a viewer's or a member's behalf.

**D2. What the checklist shows.** The card's open direct subtasks, in their manual order (the order of the task panel), each as one line: a checkbox and the title, truncated to one line. A subtask's own subtasks are not listed; such a subtask shows its own "done/total" after its title in the muted tone, and opening it shows them. Completed subtasks are not listed (the count says how many). The list shows at most 8 items and then "n more", which opens the parent, so one parent with forty subtasks cannot fill a column. No dates, labels or other facts: the card stays a card, and the subtask's own page has the rest.

**D3. Ticking.** A checkbox completes the subtask with the same `mutate()` path and operation as the list and the panel, so it works offline and converges field by field. The item leaves with the completion sequence (`motion-v2`), the ring and count update from local data, and the single-action Undo applies. Completing the last open subtask brings the existing one-key offer to complete the parent (`subtasks` "Completing a parent"). On a read-only board the checkboxes are disabled. Activating a subtask's title opens the subtask the way the card opens its task.

**D4. Drag.** The checklist is part of its card. A drag that starts anywhere on the card, the checklist included, drags the parent card, and the drag's placeholder has the card's height as drawn (unfolded or not). Subtask items are neither drag sources nor drop targets; a card dropped over another card's checklist lands in that column as over the card. Moving the parent writes what it writes today. Reordering subtasks and making a subtask its own card are out of scope.

**D5. Keyboard and screen readers.** The disclosure is a real button inside the card, after the card's open control in the Tab order and before the checklist's checkboxes; Enter or Space toggles it. Its name is "Show subtasks" or "Hide subtasks" with the count as its description ("2 of 5 subtasks completed"); it carries `aria-expanded` and `aria-controls`, and the checklist is a list named "Subtasks of <title>" whose checkboxes are named by the subtask titles. Focus stays on the button when it toggles. No new shortcut: → and ← already move between columns on a board (see the open questions). The card's accessible name stays as today; the checklist is not read as part of it. The card's open control and the disclosure are siblings, never nested, as the origin link already is.

**D6. Phone board.** The same disclosure on a phone: the count's target and each checkbox's target are at least 44 by 44 CSS pixels (`task-list-presentation` "Checkbox touch target"), the subtask's title opens the subtask page, and a hold on the card still opens its actions sheet. The column's own scroll and the board's edge scroll (`phone-board`) are unchanged.

**D7. Fold state.** A per-device set of unfolded card ids in the same device store as the list's collapsed groups, under a key of its own (`board-open:<task id>`), so the list's fold and the board's fold do not affect each other (a list unfolds by default, a card folds by default). An id whose task is gone is ignored. Nothing reaches the server.

**D8. Performance.** A folded card renders what it renders today. Only an unfolded card reads its parent's open direct subtasks from the task map the board already holds (no new query), and a change to one subtask re-renders its parent's card only, following `task-list-presentation` "List updates follow the changed rows". The cap of D2 bounds the work per card.

## Interface budget

No new chrome row, no new page menu item, no new setting, no new shortcut, no new sidebar destination and no new scroll region (the checklist grows the card inside the column's existing scroller). The card's default properties are unchanged; the checklist appears only on request.

## Data model

None. No op field, no preference, no route. Completion uses the existing operation. No dependency: no effect on image size or memory.

## Risks and trade-offs

- **The count becomes interactive.** A click on the ring and "2/5" no longer opens the task; the rest of the card still does. The target is small with a mouse; the hover state and the tooltip "Show subtasks" make it findable.
- **No board-wide "show all".** Someone who wants every card unfolded unfolds them one by one. The open questions offer a page-menu action or option B on top.
- **Device-only fold.** A card unfolded on the laptop is folded on the phone, as with the list's fold.
