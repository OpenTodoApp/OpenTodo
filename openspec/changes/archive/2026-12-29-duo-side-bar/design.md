# Design

## Decisions

**D1. The system names the edge.** `UITraitCollection.verticalBarEdge` (iOS 27.1) is `leading`, `trailing` or `unspecified`; the frame maps leading and trailing to a physical side with the layout direction and draws there. It is read at every layout of the frame's host view (bounds, safe area and trait changes lay it out), so folding, unfolding, rotating and split view move the bar. Before iOS 27.1 nothing changes.

**D2. Without an edge, the old places, but one.** The phone's bar stays at the bottom and the tablet's rail on the left, except on a phone idiom drawing the tablet layout while taller than wide (an iPhone Duo's inner display held upright), where the rail lies along the bottom, as horizontal bars stay there in Apple's guidance. An iPad never has the phone idiom, and a large iPhone reaches the tablet layout only sideways, so both keep their rail on the left.

**D3. The page narrows instead of being told.** The strip and the rail take room beside the page, which is laid out narrower, as the tablet rail already does; the `frame` event's `insetBottom` is 0 while the bar is on the side. No bridge field changes.

## Proposal

The maintainer chose from a canvas with the three poses (today and proposed) and two variants for the inner display held upright: **A, along the bottom as Apple says** (chosen) and B, on the right as sideways. The decision is recorded in `docs/design-decisions.md`.

## Data model

None. No dependency; no effect on the image size or memory.
