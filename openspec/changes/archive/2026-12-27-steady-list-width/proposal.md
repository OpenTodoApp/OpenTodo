# A list keeps one width, whatever list it is

## Why

GitHub issue #3769: on a maximised 1080p window (1920 px, sidebar at its default width), Today filled the surface while Upcoming and a short label list kept to the 64 rem column, leaving blank space on the right. The surface of a list measured 1596 px when the list scrolled (the scrollbar takes its room) and 1606 px when it did not, right across the 100 rem (1600 px) edge of `wide-screen-list`. So the width depended on how many tasks a list held, and a 1080p window, which that change meant to leave alone, sat on the edge.

## What Changes

- The page scroller keeps the scrollbar's room while it shows a list, so a list that overflows and one that fits lay out at the same width (D1).
- The 64 rem column starts at 115 rem of surface instead of 100 rem, so every 1080p window (sidebar at any width, or folded) spans the surface, and 1440p and wider screens keep the column (D2).

Pure CSS. No new op field, no route, no environment variable. ROADMAP.md: none.

## Capabilities

### Modified Capabilities

- `app-shell`: "A list keeps to a column on a very wide surface".
