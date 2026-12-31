## Why

The maintainer kept the list's add row at the top and its behaviour, but found it ugly (31 Dec, 13:59Z), and asked for no motion that disturbs people. Of three looks they chose C, "Con carattere" (Factory OT-1756), then asked for more care in use (second round) and for exact spacing (round 2b), and said to build it (OT-1762, recorded as OT-1765: "vai con tutto"). They had already approved `q` opening a small panel with the same row on pages that have no list (OT-1753).

## What Changes

- The add row gets a cared-for surface: a clear edge and a soft lift, a thin accent edge and halo while focused, and a filled accent `+` that becomes Send when there is text, in the same place and at the same size.
- It lines up with the list: the bar is 44 px tall, the `+` is 20 px like the tasks' circles and centred on them, the text starts where the titles start, and the room under the bar always holds one line of chips, so entering the row or typing moves nothing.
- Date and reminder stay in sight. Project, label, priority and the other tools sit in a small card under `⋯`. A tool in use takes the accent, and so does `⋯` when a tool inside it is in use. Escape closes the card, then leaves the row.
- The words of a chip open its field to change it.
- Until the row has been used a few times with chips, a quiet example of what it understands sits in the room under it while it has focus.
- A task added in sight is tinted for a moment (a tint only with reduced motion) and a toast "Task added" offers Undo.
- On a computer, `q` on a page without a list (calendar, habits, people, notes and the others, but not Settings) opens a small panel near the top with the same row, taking the page's day or person; Escape or a click outside closes it.

Out of scope: the phone sheet, the command bar's Add mode (still `Shift+Q` and the place outside the panel), the row's parsing and suggestions. ROADMAP: none (enhancement under the feature freeze, approved by the maintainer).

## Capabilities

### Modified Capabilities
- `design-system`: "Quick add field surface" describes look C.
- `web-app`: the add row in use (send, chips to edit, tools under ⋯, example, undo); the quick add panel.
- `keyboard-shortcuts`: `q` on a page without a list opens the panel on a computer.

## Impact

Web only: `QuickAdd`, `ParseChips`, `LineTools`, `announceAdded`, a new `QuickAddPanel`, `Shell`, `CalendarView`, `useCommandBar`, `index.css`. No op, route or setting; one device-local counter for the example. No dependency.
