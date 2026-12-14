# Proposal

## Why

A wide board with long columns is hard to move around with a mouse: the scrollbars are thin, and sideways scrolling needs Shift and the wheel or a trackpad (GitHub issue #2258). Touch already moves a board with the finger.

## What Changes

- **Drag the background to pan.** On a project's board and a saved view's board, pressing the main mouse button on the board's empty background and moving the mouse scrolls the row of columns sideways and the column under the press up and down, like a hand tool. While it pans, the pointer is a closed hand and no text is selected.
- **Everything else keeps its press.** Cards, column headings, buttons, fields and folded strips are not background: dragging a card still moves it, a heading's menu and its drag still work. A press without a move of a few pixels stays a click. A press with Shift, Ctrl, Alt or Cmd, touch and pens are left to the browser as before.

Out of scope: panning the list layout, the timeline or the calendar; an open-hand pointer over the background at rest; keyboard panning (the keyboard already moves between cards and columns).

Advances the ROADMAP item "UX polish (2026-11 feedback)".

## Capabilities

### Modified Capabilities

- `sections-and-boards`: "Board scrolling and phone layout": a mouse drags the board's background to pan.

## Impact

- `web/src/app/boardPan.ts` (new), `BoardView.tsx`, `views/ViewResults.tsx`, `index.css` (the closed hand while panning); `boardPan.test.ts`; `docs/sections-and-boards.md`.
- No data change, no op field, no new message, no new dependency.
