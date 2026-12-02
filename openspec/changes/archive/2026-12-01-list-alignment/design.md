# Design

## Context

The row's geometry was a fixed 16 px leading slot, an 8 px gap, the 20 px circle, then the time column and the title; a level of subtasks stepped 24 px. The group bar had its own geometry (8 px inset, a 12 px chevron, 6 px gaps). The two never lined up, and the empty slot made every flat list look indented. The property column (precision-rows, sidebar-brand-and-row-grid) is kept; only its edges change.

## Decisions

### D1 One leading edge, the fold arrow hangs

The circle stands at the row's 8 px inset. The leading slot stays in the DOM (`data-leading-slot`, `.row-lead`) but takes no width on a fine pointer and cancels the row's 8 px gap; the fold arrow of a task with subtasks is absolutely placed before the circle, 2 px clear of it, over the inset and the page's 32 px gutter. A level of subtasks steps 1.75 rem (the circle and its gap, `rowIndent`), so in a list without a time column a subtask's circle stands under its parent's title; with a time column it stands under the parent's time, and the titles keep one column per level, and the drop line (`dropIndent`) and the sideways drag step (`indentStep`) follow it. The arrow is outside the row's box, so it must not depend on `overflow-clip-margin` under the paint containment of `content-visibility: auto` (Chromium honours the margin there; Firefox's support for it under containment is not documented, and WebKit draws every row anyway). Instead a row with a fold arrow draws normally at every pointer (`.row-offscreen:has(> [data-leading-slot] button)`; such rows are few, and touch already did this), and a long list's block (`.row-block`, which contains its rows) reaches 1 rem into the gutter with a negative start margin and the same padding, so its rows stay put and a top-level arrow (16 px before the row with a mouse) lies inside the block's own box. The clip margin stays 0.25 rem. On touch the rest of the arrow's 44 px area beyond 1 rem stays dead inside a block, as before.

The arrow ends 4 px before the circle with a mouse and takes the app's focus ring (`outline-focus`, 2 px, no offset), so the ring keeps a 2 px gap from the circle; on touch the ring is drawn around the glyph's 28 px circle, not the 44 px area.

The drag's sideways step reads the dragged row's `--row-step` (`indentStep(row)`): 1.75 rem on `:root` for the task row, 1.5 rem on `[data-phone-row]` for the phone's own row (its `INDENT_REM`), so N steps to the right nest N levels on both renderers. The Daily check's slot names and empty slots (`.row-title-inset`, `.row-inset`) and the field columns' Task header follow the same edges.

On a coarse pointer the arrow's 44 px area has to end where the circle's begins (phone-row-controls D2); hanging it would push it 16 px past the gutter at the top level. So a coarse pointer keeps a 24 px lead (`--row-lead: 1.5rem`) in every list, and the group bar's inset adds the same lead (`.row-inset`), so bar and rows stay aligned on every device.

Rejected: keep the slot only in lists with subtasks (checkboxes would jump between a project with subtasks and Today); hang the arrow on touch too (a 28 px target at the top level on a tablet); move the arrow after the circle (the circle would no longer be the first thing on every row).

### D2 The group header follows the rows; the count is a pill

In a bar (and a tinted header) the 12 px chevron is centred over the 20 px circles (4 px each side) and the label starts 8 px after them, where titles without a time start; a bar without a chevron keeps an empty chevron place, so every bar's label starts at that one edge (no zig-zag between collapsible and fixed bars). On a board column and the phone's quiet heading the chevron stays beside the label: there are no rows' columns to follow.

The count is a pill after the label: `bg-selected`, the muted figure at the hint size (11.5 px, 500), 18 px tall, 6 px padding. `bg-selected` is the neutral step one above every surface a header sits on (raised bar, surface, canvas, board column) in light and dark, and muted on selected is an existing contrast pair, so no token is added. `countTone` goes: one look everywhere.

Rejected: the count right-aligned at the bar's end (it would collide with the trailing actions and Earlier's buttons, and sit far from its label on a wide list); a new `count` surface token (an alias of `selected` today, with a theme document to sync for nothing); larger gap with plain faint text (still reads as the date's day number).

### D3 Calmer facts

- 12 px (`column-gap: 0.75rem`) between the head and the property column, on top of each slot's own lead gap, so the counts never touch the project.
- A slot's 12 px lead gap belongs to the column's cells only (`[data-row-props] > [data-row-cell]`); a Detailed row's date cell no longer starts 12 px right of the title.
- The Inbox's source line spans the row under the title (`grid-column: 1 / 3`), after the facts' line when there is one; inbox-triage already says "a second line under its title".

Rejected: wider slot gaps (they take the title's room); dropping the priority mark beside the title (row-layouts D3 keeps priority off colour alone).

### D4 No empty end

`unusedSlots` learns one more slot, `origin`: a list in which no row has a shown origin (an import without a URL shows none) and no row has an urgency score leaves out the trailing group, so the title gets its 6 rem plus gap. The revealed actions are absolutely placed at the row's end, so in such a list they now cover the column's last cells while the row is hovered or focused (the date or assignee, or the estimate where those slots are off, as in Upcoming): with the empty end they covered the end and part of the date. A hover reveal over the facts is accepted; the facts are back when the pointer leaves, and the task panel shows them all. The decision is the list's, never the visible rows', like the other slots.

Rejected: a narrower trailing group on every list (origins would be cut on lists that have them).

### D5 One group rhythm

Every group section leaves 12 px under its last row (date groups had 16 px, sections 12 px).

## Interface budget

No chrome is added above a list's first item; no property becomes visible by default; no scroll region or shortcut changes.

## Data model

None: presentation only, no op, field or setting. Offline and convergence behaviour are unchanged.

## Risks

- Every visual baseline with task rows or group headers changes; they are regenerated in this change.
- The hanging arrow overlaps the page's gutter: it needs 16 px of gutter with a mouse. Every page has at least 16 px.
- The phone draws its own rows; only its group headers change (the pill).
