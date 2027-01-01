# Design

## Context

The prototype (project files t3-ui/barra-in-basso, artifact "Barra in basso") ran the real shell with a layer of CSS and a script. It found three causes of flicker that the real component has to avoid: the typed lists opened below the bar and ran past the window, so the page scrolled and the sticky bar jumped; anchored panels flipped sides while they resized near the bottom; and a lift on focus dropped and rose when a menu took the focus.

## Decisions

### D1 · A sticky row at the end of the column

The quick add row moves after the list and becomes `position: sticky; bottom: 0` inside the page's scroller, with a fade of the surface behind it. No fixed layer: it stays in the column, follows the task panel's width and needs no measuring of the header any more.

### D2 · One place for every choice

`useAnchored` gets a `bar` mode: the reference is the bar's form, the placement is top-start, no flip, and the size is capped to the room above. TokenSuggest takes it for the bar. One entrance animation for all.

### D3 · The landing

`announceIfOutOfSight` already finds the new row. With the bar, a rendered row is revealed with `revealRow` (which now keeps rows above whatever floats at the bottom, `floatingTop`) and gets `data-just-added` for 1.7 s, instead of the "Added to the bottom of …" toast; a task that went to another list keeps its toast, lifted above the bar by `--bar-lift`.

### D4 · Suggestions on the device

A small module scores the open tasks against the line's words (no stop words, at least 3 letters). "With" and "waiting for" words are a table in `barSuggest.ts`, one entry per language the parser reads; they stay out of the parser's vocabulary, which the Go port shares. The day is the weekday most similar dated tasks share. A project, label or day is appended to the line as its token, so the parser shows its chip; "with" and "waiting for" are pills held until the task is added (`person_id`, and `waiting_on` written in the creating batch with today as its start). Tab takes the first pill.

## Interface budget

No new destination, setting or shortcut. One surface moves; the note replaces a toast.

## Patterns

"Quick add" and "Toasts" of docs/design-patterns.md; a new decision row in docs/design-decisions.md.

## Data, size, memory

No data change, no op, no server change, no dependency. A few kB of code, within the first-load budget (the suggestions load with the quick add).
