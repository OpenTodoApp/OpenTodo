# Design

## Context

The prototype (project files t3-ui/barra-in-basso, artifact "Barra in basso") ran the real shell with a layer of CSS and a script. It found three causes of flicker that the real component has to avoid: the typed lists opened below the bar and ran past the window, so the page scrolled and the sticky bar jumped; anchored panels flipped sides while they resized near the bottom; and a lift on focus dropped and rose when a menu took the focus.

## Decisions

### D1 · A sticky row at the end of the column

The quick add row moves after the list and becomes `position: sticky; bottom: 0` inside the page's scroller, with a fade of the surface behind it. No fixed layer: it stays in the column, follows the task panel's width and needs no measuring of the header any more.

### D2 · One place for every choice

`useAnchored` gets a `bar` mode: the reference is the bar's form, the placement is top-start, no flip, and the size is capped to the room above. TokenSuggest takes it for the bar. One entrance animation for all.

### D3 · The landing

`addedWhere.ts` already knows where a task went. The page asks whether the new row is rendered; if so it scrolls it into view (nearest) and sets `data-just-added` for 1.7 s, else the note over the bar replaces the toast.

### D4 · Suggestions on the device

A small module scores the open tasks against the line's words (no stop words, at least 3 letters). Day, "with" and "waiting for" words live in the language files, so translators own them. The pills share the typed lists' place and keys.

## Interface budget

No new destination, setting or shortcut. One surface moves; the note replaces a toast.

## Patterns

"Quick add" and "Toasts" of docs/design-patterns.md; a new decision row in docs/design-decisions.md.

## Data, size, memory

No data change, no op, no server change, no dependency. A few kB of code, within the first-load budget (the suggestions load with the quick add).
