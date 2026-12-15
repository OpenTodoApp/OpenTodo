# The formatting row stays in view in a long note

## Why

GitHub issues #2014 and #3001: in a long note the formatting row sits above the editor and scrolls away with the first lines, so changing the formatting halfway down means scrolling back to the top. On a phone the row is the only way to format without a keyboard. #3001 also shows a wrapped line in a list item starting one space in, so the text no longer lines up under its bullet.

## What Changes

- The formatting row (on touch while writing, on a computer while the Formatting toggle is pressed) sticks at the top of the panel's or page's scroller while the note scrolls: right under the page's own sticky header, on the scroller's background, with the note's corner buttons (Outline, Markdown, Formatting) beside it. It goes with the note once the note's end scrolls past.
- A line of a note that wraps starts at the text's edge: a space at the end of a line no longer opens the next one.

No new op field, no new route, no new environment variable, nothing stored.

## Out of scope

- A height limit on the note with a scroller of its own (a second scroll region; the sticky row answers the need behind it).
- A wider reading column: the column keeps its width (`Readable note typography`); the docked note can already be widened with its edge.

ROADMAP.md: none (an improvement from issues).

## Capabilities

### Modified Capabilities

- `rich-text-editing`: the formatting row stays in view while a long note scrolls.
