# Design

## Context

`watchEdgeSwipe` (edge-swipe-menu, edge-swipe-back, swipe-back-follows) read `pointerdown`, `pointermove`, `pointerup` and `pointercancel`. Under `@media (pointer: coarse)` every element has `touch-action: manipulation`, which leaves panning in both directions to the browser. Pointer events never let a page stop a pan that the element's `touch-action` allows: the browser starts it and fires `pointercancel`.

- On a list page the press in the edge strip lands on a row, and swipeable rows are `touch-pan-y`: the browser cannot pan sideways, so the pointer stream reaches the release and the menu opens.
- On a task page (or a note, or any page with a back arrow) the press lands on the page, which may pan sideways. The follower moves `#content` to the right, so the frame has something to pan to. WebKit takes the drag after a few points and cancels the pointer: the page slides 20 to 30 px, then springs back. Chromium's touch emulation shows the same (`pointercancel` after 24 px).
- A diagonal that reached the sideways lock first was followed while the browser kept scrolling the page vertically, which is the "weird" back of the report.

`back()` is defined on those pages (`PhoneTaskPage` sets the page bar's Back, the swipe reads `pageBar().back.onClick`), and the commit rule is not involved: the swipe never reached the release.

## Decisions

### D1. Touch events, held from the first clearly sideways move

The swipe listens for `touchstart` on the window (passive), and for `touchmove` (not passive), `touchend` and `touchcancel` on the window for as long as it watches: iOS WebKit decides whether a touch may scroll from the listeners present when the touch starts, so a listener added by the swipe's own `touchstart` could not hold the page (the pattern of `lib/dnd.ts` `holdPage`). Between swipes the listeners do nothing. While undecided, a move at least 4 px to the right and at least twice as far sideways as up or down is prevented, so the browser never starts a pan before the lock (12 px across, under 8 px up or down) can take the touch; once taken, every move is prevented. A drift of a point or two, and any move that goes up or down more than that, is not prevented, so iOS (which sends every point) still lets that touch scroll; one that reaches the vertical lock first hands the touch to the scroll.

Touch events go to the node the touch started on, even after a render takes it out of the document, and then they no longer bubble to the window. While a swipe is under way it also listens on that node, and acts there only while the node is out of the document, so an event in the page is handled once, on the window, after any gesture that holds it first.

Rejected: `touch-action: pan-y` on the page under 768 px. The page would lose sideways panning that some content needs (a wide table in a note, code blocks), and an element's own `touch-action` still wins over it. Rejected: an invisible strip at the edge with `touch-action: none`. It would take taps meant for controls at the edge.

### D2. What ends a swipe

A `touchcancel` (the system took the touch, a call came in) and a second finger, even one that only taps, spring the page back and do nothing. Velocity is read from the events' own time stamps. A move another gesture already prevented (a lifted drag) is never taken. A mouse sends no touch events, so it never starts the swipe, as before.

## Interface budget

No change to any screen: no chrome, no task property, no destination, no scroll region, no shortcut.

## Data model

None. No server change, no dependency, no effect on image size or memory.

## Risks

- A touch that starts in the 20 px strip and first moves clearly to the right (4 px or more, at least twice as far as up or down) is held, and a vertical scroll can no longer start from it; a drift of a point or two is not held. The strip already belongs to the edge swipe.
- Sideways scrolling (a wide table in a note, a code block) can no longer start from the 20 px strip: a rightward move there is the edge swipe's. It still starts anywhere else.
- Not compiled or run on a device here; the Swift shell is unchanged.
