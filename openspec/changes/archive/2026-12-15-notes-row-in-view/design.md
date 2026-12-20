# Design

## D1. Sticky, not a second scroller

The row is `position: sticky` inside the note's frame, so it sticks only while the note itself is in view and leaves with it. Its `top` is measured (`notesRowTop.ts`): the bottom of the page's sticky header (`[data-page-header]`, or the phone's `[data-phone-header]`), followed with a ResizeObserver; with no sticky header (the docked panel), minus the scroller's top padding so no line shows above it. Rejected: limiting the note's height with its own scroller (a fourth scroll region on the note page, and two nested scrollers on a phone), and a row fixed above the keyboard (the visual viewport differs between browsers and the native shells).

The corner's buttons stick with the row (a zero-height sticky strip at the frame's top, over the row's end padding), so the Formatting toggle stays beside the row it controls.

## D2. Wrapped lines

The editor used `white-space: break-spaces` (ProseMirror's default), which lets a space that does not fit at a line's end start the next line; `pre-wrap` hangs it at the end instead. Typed spaces are kept either way.

## Data model

None.

## Interface budget

No new row of chrome: the row already exists above the note; it now stays in view. No new scroll region.
