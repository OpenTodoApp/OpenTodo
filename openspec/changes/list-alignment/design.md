# Design

## Context

The row's geometry was a fixed 16 px leading slot, an 8 px gap, the 20 px circle, then the time column and the title; a level of subtasks stepped 24 px. The group bar had its own geometry (8 px inset, a 12 px chevron, 6 px gaps). The two never lined up, and the empty slot made every flat list look indented. The property column (precision-rows, sidebar-brand-and-row-grid) is kept; only its edges change.

## Decisions

### D1 One leading edge, the fold arrow hangs

The circle stands at the row's 8 px inset. The leading slot stays in the DOM (`data-leading-slot`, `.row-lead`) but takes no width on a fine pointer and cancels the row's 8 px gap; the fold arrow of a task with subtasks is absolutely placed before the circle, 2 px clear of it, over the inset and the page's 32 px gutter. A level of subtasks steps 1.75 rem (the circle and its gap), so a subtask's circle stands under its parent's title (`rowIndent`), and the drop line (`dropIndent`) and the sideways drag step (`indentStep`) follow it. The row's paint containment clip margin grows from 0.25 rem to 1.5 rem so a row skipped off screen still draws its hanging arrow.

On a coarse pointer the arrow's 44 px area has to end where the circle's begins (phone-row-controls D2); hanging it would push it 16 px past the gutter at the top level. So a coarse pointer keeps a 24 px lead (`--row-lead: 1.5rem`) in every list, and the group bar's inset adds the same lead (`.row-inset`), so bar and rows stay aligned on every device.

Rejected: keep the slot only in lists with subtasks (checkboxes would jump between a project with subtasks and Today); hang the arrow on touch too (a 28 px target at the top level on a tablet); move the arrow after the circle (the circle would no longer be the first thing on every row).

### D2 The group header follows the rows; the count is a pill

In a bar (and a tinted header) the chevron sits in a 28 px box whose first 20 px stand over the circles, so the label starts where titles without a time start; a header without a chevron starts its label at the circles. On a board column and the phone's quiet heading the chevron stays beside the label: there are no rows' columns to follow.

The count is a pill after the label: `bg-selected`, the muted figure at the hint size (11.5 px, 500), 18 px tall, 6 px padding. `bg-selected` is the neutral step one above every surface a header sits on (raised bar, surface, canvas, board column) in light and dark, and muted on selected is an existing contrast pair, so no token is added. `countTone` goes: one look everywhere.

Rejected: the count right-aligned at the bar's end (it would collide with the trailing actions and Earlier's buttons, and sit far from its label on a wide list); a new `count` surface token (an alias of `selected` today, with a theme document to sync for nothing); larger gap with plain faint text (still reads as the date's day number).

### D3 Calmer facts

- 12 px (`column-gap: 0.75rem`) between the head and the property column, on top of each slot's own lead gap, so the counts never touch the project.
- A slot's 12 px lead gap belongs to the column's cells only (`[data-row-props] > [data-row-cell]`); a Detailed row's date cell no longer starts 12 px right of the title.
- The Inbox's source line spans the row under the title (`grid-column: 1 / 3`), after the facts' line when there is one; inbox-triage already says "a second line under its title".

Rejected: wider slot gaps (they take the title's room); dropping the priority mark beside the title (row-layouts D3 keeps priority off colour alone).

### D4 No empty end

`unusedSlots` learns one more slot, `origin`: a list in which no row has a shown origin (an import without a URL shows none) and no row has an urgency score leaves out the trailing group, so the title gets its 6 rem plus gap. The revealed actions are absolutely placed at the row's end and already covered the dates when hovered, so nothing they overlap changes. The decision is the list's, never the visible rows', like the other slots.

Rejected: a narrower trailing group on every list (origins would be cut on lists that have them).

### D5 One group rhythm

Every group section leaves 12 px under its last row (date groups had 16 px, sections 12 px).

## Interface budget

No chrome is added above a list's first item; no property becomes visible by default; no scroll region or shortcut changes.

## Data model

None: presentation only, no op, field or setting. Offline and convergence behaviour are unchanged.

## Risks

- Every visual baseline with task rows or group headers changes; they are regenerated in this change.
- The hanging arrow overlaps the page's gutter: a page with a gutter under 20 px on a fine pointer would clip it. Every page has at least 16 px plus the row's 8 px inset.
- The phone draws its own rows; only its group headers change (the pill).
