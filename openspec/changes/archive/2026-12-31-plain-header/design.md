# Design

## Context

From 768 px every page has one compact header row (`calm-precise-desktop` D2), sticky over the page's scroller, on a solid band with a hairline under it.

## Decisions

### D1 · No rule, a fade

A level-one header with its own row, whose page does not show its title itself, gets `data-page-plain`: no `border-b`. The sticky band keeps its solid surface, so the list never shows under the title, and a 0.75 rem gradient from the surface to transparent under the band softens the edge where rows pass under it.

### D2 · Quieter actions

The header's action buttons take `--ot-faint` instead of `--ot-muted`, and `--ot-text` while hovered, focus-visible or expanded. Both tones keep at least 3:1 against the surface. Nothing is hidden.

### D3 · Shorter while scrolling, never narrower

A sticky plain header reads the scroller's position: past 24 px it is `data-page-plain="scrolled"`, and back under 4 px it is `rest` again (two thresholds, so its own change of height never flips it). At rest the title is at `text-h2` with 1 rem above the row; scrolled it is at the row's `text-h3` with `page-top` above, and the day's briefing folds to nothing. Height, size and opacity ease over `--duration-moment`; with reduced motion they change at once. Its width, its side padding and the title's left edge never change, and there is no box: pixari liked the island's idea of a header that stays and gets smaller, not its narrowing or its capsule.

Alternatives: the plain header that never changes (OT-1709) stays as the fallback. 1 · Isola (a glass capsule that drew in on scroll, with actions on hover) was built and turned down once seen (Factory OT-1679, then pixari's feedback of 31 December). 2 · Una riga and 3 · La giornata were not chosen. The proposal was shown on the real app; its pictures are in Factory.

## Interface budget

Less chrome than today: the same row, no rule. No new property, destination, scroller or shortcut.

## Patterns

Uses "Page template" of docs/design-patterns.md; the decision is recorded in docs/design-decisions.md.

## Data, size, memory

No data model change; no dependency; a few lines of CSS.
