# Design

## D1: The background pans; nothing that has its own press does

A ref callback, `panBoard`, on a board's scroller (`[data-board]`) listens for `pointerdown` from a mouse with the main button and no modifier key. The press counts only on the background: not inside a card (`[data-task-id]`, `li`), a column's heading (`[data-section-heading]`, `[data-group-header]`), a folded strip, or any control (buttons, links, fields, labels, forms, `[contenteditable]`, `[role="button"]`, `[draggable="true"]`). So the board's gaps, a column's empty area below its cards and its padding pan; nothing else changes.

After 4 px of movement the press becomes a pan: the row's `scrollLeft` and a vertical scroller's `scrollTop` follow the mouse. The vertical scroller is the cards list of the column under the press when it can scroll, else the page's main scroller (a project board's page does not scroll, so then only the row moves). The click that ends a pan is swallowed so it does not act on the background; a press that never moved stays a click.

While panning, the board carries `data-panning`: the pointer is a closed hand (`cursor: grabbing`) and text selection is off.

Alternatives rejected:
- *Pan from anywhere, cards included, after a hold*: fights the card drag (lib/dnd) and the click that opens a card.
- *An open hand over the background at rest*: signals a mode that is not there for the rest of the board's chrome, and the calm look avoids extra cursors; the closed hand shows once it pans.
- *Space + drag, as in design tools*: Space is taken by the board's keyboard.
- *Momentum after release*: more code, little gain with a mouse.

## Data model

None. Presentation only; offline the same.

## Interface budget

No chrome, no new shortcut, no new text. A pointer style while panning only.

## Size

No dependency; about fifty lines in a module both boards already load with.
