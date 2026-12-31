# Design

## Context

From 768 px every page has one compact header row (`calm-precise-desktop` D2), sticky over the page's scroller, on a solid band with a hairline under it.

## Decisions

### D1 · No rule, a fade

A level-one header with its own row, whose page does not show its title itself, gets `data-page-plain`: no `border-b`. The sticky band keeps its solid surface, so the list never shows under the title, and a 0.75 rem gradient from the surface to transparent under the band softens the edge where rows pass under it. Nothing animates.

### D2 · Quieter actions

The header's action buttons take `--ot-faint` instead of `--ot-muted`, and `--ot-text` while hovered, focus-visible or expanded. Both tones keep at least 3:1 against the surface. Nothing is hidden.

Alternatives: 1 · Isola (a glass capsule that drew in on scroll, with actions on hover) was built and turned down once seen (Factory OT-1679, then pixari's feedback of 31 December). 2 · Una riga and 3 · La giornata were not chosen. The proposal was shown on the real app; its pictures are in Factory.

## Interface budget

Less chrome than today: the same row, no rule. No new property, destination, scroller or shortcut.

## Patterns

Uses "Page template" of docs/design-patterns.md; the decision is recorded in docs/design-decisions.md.

## Data, size, memory

No data model change; no dependency; a few lines of CSS.
