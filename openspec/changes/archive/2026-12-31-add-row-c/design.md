## Context

Chosen from a working prototype on the real app (artifact "La riga, direzione C"), after three looks (A Leggera, B Parte della lista, C Con carattere) and two rounds on C. Factory: OT-1753 (panel), OT-1756 (C), OT-1765 (build). The row stays the 1.34.0 row of `add-row-as-before`; only its look and the details below change.

## Decisions

- **D1 One look for every line row.** The surface rules apply to `[data-quick-add-layout="line"]` (lists, sections, review, calendar's add dialog). The alignment with the list (the bar reaching 5 px past the list's edge, text at 36 px) applies only to a list's sticky row (`[data-quick-add-row]`) and to the panel, where it is measured.
- **D2 Spacing.** Bar 44 px (lead 42 px + border), `+` 20 px with 12 px to its left, above and below, icon buttons 28 px side by side, 12 px visual right margin. Under the bar one line of room (1.75 rem) is always kept.
- **D3 Send.** A submit button sits in the `+`'s place and shows only when the field has text; it takes no tab stop (Enter is the keyboard path) and never takes focus from the field.
- **D4 Tools under ⋯.** Date and reminder stay as buttons; the other tools render inside a card under `⋯` (a group with a name per tool). The card is a disclosure (`aria-expanded`); Escape on the page or a press outside closes it first. No icon in sight ever moves.
- **D5 Example.** Device-local count (`deviceStorage`, key `quickAddExampleUses`) of rows added with at least one chip; from 3 on, the example no longer shows. Not synced: it is about this person on this device learning the row.
- **D6 Undo.** `announceIfOutOfSight` tints a row that lands in sight (`data-just-added`, 1.6 s, opacity of a background tint only; with reduced motion a still tint) and shows "Task added · Undo", which deletes the task through `deleteTask` (an op, undoable from history).
- **D7 Panel.** `QuickAddPanel` in the Shell registers an opener while the window is at least 48 rem and the page is not Settings; `q` (via `useCommandBar`) and the calendar's `q` call it first. It closes on route change, Escape and a press outside, and adds through `addFromBar` with the page's context (calendar day as due, a person's page as the person).

## Interface budget

No new chrome above the list (the row is the same single row); tools in sight go down from up to 7 to 3 (date, reminder, ⋯); no new scroll region; `q` keeps its key, registered as before.

## Risks

- A line with many chips wraps to a second line and moves the list once, as before.
- Visual baselines of every story with the row change.
