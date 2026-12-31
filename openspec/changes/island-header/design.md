# Design

## Context

From 768 px every page has one compact header row (`calm-precise-desktop` D2), sticky over the page's scroller, drawn as a full-width band with a hairline under it. A day page adds its briefing under the row.

## Decisions

### D1 · A capsule on the band, drawn in on scroll

The header element keeps its place and its sticky band (the quick add under it measures the header's bottom, `useBelowStickyHeader`), and its row goes inside a capsule: rounded 1 rem, the pop surface at 82 % with a blur, an inner light edge, a 1 px border and a soft shadow, the same recipe as the floating surfaces. Past 12 px of scrolled content (`data-page-island="scrolled"`) the capsule takes 12 % margin at each side and a deeper shadow, and the briefing folds to zero height. A narrow header (`data-page-narrow`, tablet beside the sidebar or the docked panel) keeps its full width. Motion uses `--duration-moment` and `--ease-calm`, none with reduced motion.

Alternatives (shown on the real app, Factory OT-1679, pictures 107-109): 2 · Una riga (no strip, a large title aligned with the rows, shrinking on scroll) and 3 · La giornata (Today's timed tasks on a day line, a project's progress in its colour). pixari chose 1 · Isola. The proposal was a spike on the real app, not workbench stories; its pictures are in Factory.

### D2 · Actions on demand, only where a pointer hovers

`@media (hover: hover) and (pointer: fine)`: the page's actions other than the menus are transparent until the header is hovered or holds the focus, or one of them has its menu open; they stay in the tab order, so the keyboard reaches them and shows them. On a touch tablet nothing is hidden.

### D3 · Where it applies

Only a level-one, sticky header with its own row (from 768 px), whose page does not show its title itself. The phone's bar, the phone day head, a note's page and level-two headers are unchanged.

## Interface budget

No new chrome: the same one row above the list (the briefing line only at rest on a day page, as today), no new property, destination, scroller or shortcut.

## Patterns

Uses "Floating surfaces" and "Page template" of docs/design-patterns.md; the decision is recorded in docs/design-decisions.md ("The header is an island").

## Data, size, memory

No data model change; no dependency; a few hundred bytes of CSS.
