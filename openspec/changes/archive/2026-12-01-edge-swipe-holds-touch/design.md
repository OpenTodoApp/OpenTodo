# Design

## Context

`watchEdgeSwipe` (edge-swipe-menu, edge-swipe-back, swipe-back-follows) read `pointerdown`, `pointermove`, `pointerup` and `pointercancel`. Under `@media (pointer: coarse)` every element has `touch-action: manipulation`, which leaves panning in both directions to the browser. Pointer events never let a page stop a pan that the element's `touch-action` allows: the browser starts it and fires `pointercancel`.

- On a list page the press in the edge strip lands on a row, and swipeable rows are `touch-pan-y`: the browser cannot pan sideways, so the pointer stream reaches the release and the menu opens.
- On a task page (or a note, or any page with a back arrow) the press lands on the page, which may pan sideways. The follower moves `#content` to the right, so the frame has something to pan to. WebKit takes the drag after a few points and cancels the pointer: the page slides 20 to 30 px, then springs back. Chromium's touch emulation shows the same (`pointercancel` after 24 px).
- A diagonal that reached the sideways lock first was followed while the browser kept scrolling the page vertically, which is the "weird" back of the report.

`back()` is defined on those pages (`PhoneTaskPage` sets the page bar's Back, the swipe reads `pageBar().back.onClick`), and the commit rule is not involved: the swipe never reached the release.

## Decisions

### D1. Touch events, held from the first sideways move

The swipe listens for `touchstart` on the window (passive) and, only while a touch that started in the strip is down, for `touchmove` (not passive), `touchend` and `touchcancel`, as pull to sync does. While undecided, a move that goes right more than down is prevented, so the browser never starts a pan before the lock (12 px across, under 8 px down) can take the touch; once taken, every move is prevented. A move that goes down more than sideways is not prevented, and one that reaches the vertical lock first hands the touch to the scroll.

Rejected: `touch-action: pan-y` on the page under 768 px. The page would lose sideways panning that some content needs (a wide table in a note, code blocks), and an element's own `touch-action` still wins over it. Rejected: an invisible strip at the edge with `touch-action: none`. It would take taps meant for controls at the edge.

### D2. What ends a swipe

A `touchcancel` (the system took the touch, a call came in) and a second finger spring the page back and do nothing. A move another gesture already prevented (a lifted drag) is never taken. A mouse sends no touch events, so it never starts the swipe, as before.

## Interface budget

No change to any screen: no chrome, no task property, no destination, no scroll region, no shortcut.

## Data model

None. No server change, no dependency, no effect on image size or memory.

## Risks

- A vertical scroll that starts in the 20 px strip and first moves a little to the right is held for those first moves; it scrolls once the move is clearly vertical. The strip already belongs to the edge swipe.
- Not compiled or run on a device here; the Swift shell is unchanged.
