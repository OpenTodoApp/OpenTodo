# Proposal

## Why

On the iPhone app (1.11.0), the edge swipe opens the menu on a top-level page but fails on a page with a back arrow, such as a task's page: the page slides a little, then springs back and nothing happens. A downward diagonal sometimes goes back, in a way that looks broken (GitHub issue 2280). The edge swipe should do what the button at the top left does.

The swipe listens to pointer events. Every element allows the browser to pan (`touch-action: manipulation`, from no-double-tap-zoom), and pointer events cannot stop a pan once it has started. A list page works because the press lands on a row, which only lets the browser pan vertically (`touch-pan-y`), so the sideways drag stays with the page. On a task page nothing under the edge restricts panning, and the page that follows the finger overflows its frame to the right: WebKit takes the drag for its own pan after a few points and sends `pointercancel`, so the page springs back. A diagonal that the swipe takes before the browser does is followed sideways while the browser scrolls it vertically.

## What Changes

- The edge swipe listens to touch events instead and holds the touch (prevents its moves) from the first clearly sideways move from the edge, so the browser neither pans, scrolls nor cancels it while the page follows the finger. A drift of a point or two, a move that goes up or down more than sideways, and a move a lifted drag holds are left alone. It keeps following when a render replaces the element the touch started on.
- Once taken, a diagonal follows sideways only, with the page still under it, and goes back by the same rule (a third of the width or a flick).
- A second finger (even a tap) or a `touchcancel` springs the page back and does nothing.

Out of scope: the iOS web view's own history gesture (stays off), the row swipes and the drag, which keep pointer events, and the thresholds of the swipe (unchanged). No Swift change. Advances the ROADMAP's "Shells that feel native".

No new field, no op schema change, no new environment variable. Not **BREAKING**.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-app`: the back swipe holds the touch, so the browser never takes it over; a diagonal is followed sideways only.

## Impact

- `web/src/app/edgeSwipe.ts` (`watchEdgeSwipe`), its tests, and the layout check's swipe back (`scripts/e2e-layout.mjs`, now real touch input through the browser).
