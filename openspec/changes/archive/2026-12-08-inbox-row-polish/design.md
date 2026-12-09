# Design

## Context

`RowActionCluster` (`web/src/app/task-list/RowActionCluster.tsx`) is absolutely placed over the row's end (`absolute top-px inset-e-1 z-raised`) and reserves no room. Its `shown` classes are `group-hover` or `group-focus-within`. The row's cursor is real focus on `[data-row-open]` (`useListBindings.ts`), so the cursor row always matches `focus-within` and shows the cluster. `index.css` has a rule from `state-fixes` that hides the cluster on the docked row (`[data-in-panel]`) unless focus is inside the cluster or one of its popovers is open, but `group-focus-within` still wins for the cursor.

The green box is the global `:where(:focus-visible)` outline on `[data-row-open]`, a `flex-1` button that is the title column. `.row-selected` draws the fill and its `::before` the 2 px bar. `RowTitle` (`TaskRow.tsx`) renders the title as plain text with `line-clamp-2 break-words` and a tooltip when cut. Notes render addresses as links (rich-text-editing "Bare addresses read as links"); titles do not.

## Goals / Non-Goals

**Goals:** no row action over a title unless the pointer or the user's own Tab asked for it; one shape for focus on a row; addresses that do not take two lines.

**Non-goals:** making addresses in titles clickable (the trailing link chip already opens a task's link); changing where the cluster sits; a setting for any of it.

## Decisions

**D1. Reveal on `:hover` or `:focus-within` of the cluster itself.** The `shown` classes become `group-hover` plus `has-[[data-row-actions]_:focus-visible]` (or the cluster's own `focus-within`); `group-focus-within` goes. The `[data-in-panel]` rule from `state-fixes` keeps its hover part and loses what the general rule now covers. Tab order is unchanged: the actions are real buttons that are only transparent at rest, so Tab from the open control lands on Edit, and the cluster shows because focus is now inside it.

Alternatives considered:
- Keep the reveal on focus and give the title's first line end padding while the cluster shows: the title would rewrap as the cursor moves, which the requirement forbids.
- Reveal on focus only from 56 rem of row width: two rules for one control, and narrow lists are where the cursor moves most.

**D2. The focus ring goes on the row.** `[data-row-open]:focus-visible` draws no outline. The row container draws the token ring as `outline: 2px solid var(--color-focus)` with `outline-offset: -2px` when `:has([data-row-open]:focus-visible)` (3 px in high contrast), inside its radius. It was first planned as an inset `box-shadow`; the row already transitions its own `box-shadow` for drag and press, so an outline cannot clash with them. Inside the edge it never collides with the 2 px bar, which is a `::before` at the leading edge. A pointer click gives `:focus` without `:focus-visible`, so no ring shows, as browsers already do for buttons. The token lint gets the pair focus on selected-row and on surface, to keep the 3:1 rule checked (`ui/tokens/pairs.ts`).

**D3. Short addresses are a display transform.** `lib/shortAddress.ts` finds `https?://` tokens with the same pattern the link chip uses (`linkOrigin` in `OriginChip.tsx`). For each it returns host without `www.`, then `/…/` and the last non-empty path segment cut at 24 characters with `…`, or `host/segment` when the path has one segment, or the host alone. `RowTitle` renders the transformed text. It sets the tooltip to the full title whenever a token was shortened, not only when the line is cut, and `aria-description` to the full title. The accessible name is the visible text, which keeps WCAG 2.5.3 (the lesson of `row-link-label-in-name`). Nothing is stored. Search, the editors, the page, the panel, the CLI, MCP and exports read the stored title.

**D4. Data model, budget, size.** No op field, no route, no server change, nothing written. No dependency: image size and memory unchanged; `shortAddress.ts` is under 1 kB in the main chunk. Interface budget: no chrome added above a list's first item, no task property added, no sidebar destination, no scroll region, no shortcut.

## Risks / Trade-offs

- **In a tree list Tab indents** (`list.indent`, as the shortcut registry's `list.row-actions` already says), so there the cluster is reached by pointer only; its every action has a key. Checked in Chromium on 2026-12-07: in Today Tab from the cursor lands on Edit and the cluster shows; in the Inbox (a tree) Tab indents, as before this change.
- **Keyboard users lose the cluster as a hint of what a row can do.** → Every action has a key, named in the `?` sheet and in the row menu (`.`); Tab still reveals the cluster. The audit's M-rules for hidden-but-focusable controls (`focus-exempt.json`) are re-run.
- **A title that is only an address shows less than its text.** → The tooltip and description hold it; opening the task shows it whole.
- **An address inside a code-like title, such as `curl https://…`.** → It is shortened the same way; the full text is one hover away. Recorded for the trial.

## Migration Plan

One pull request. No data migration. Reverting is reverting the commits.
