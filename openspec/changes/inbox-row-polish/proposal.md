# Proposal

## Why

The Inbox, looked at with a task docked in its split at 1280 px on the seeded preview (2026-12-07, `shots/ideas/inbox-task-detail-1280-light.png`), shows three things that make a row harder to read than it needs to be:

- **The row actions cover the title.** The docked row is the keyboard cursor, and its open control has focus, so the floating cluster (Edit, Schedule, Priority, More) is revealed by focus and sits over the end of the title's first line ("…a long title th[✎ 📅 ⚑ ⋯]"). It shows as soon as `j` or `k` lands on a row, in every narrow list, not only the Inbox. The rule from `state-fixes` hides it on hover of the docked row but not on focus.
- **The cursor row looks like a field being edited.** The focus outline is drawn around the row's open control, which is the title column, so a green box sits around the title inside the selected row's bar and fill. It reads as an input.
- **A web address as a title fills two lines** ("Read https://example.com/a/very/long/path/that/…") and is cut mid-word, because titles are plain text with no shortening.

The fourth finding of the same review, the Inbox's two numbers, is already settled by the open change `state-fixes` (one number: the Inbox's tasks with their subtasks) and is left to it.

## What Changes

- **The row actions show for the pointer or for their own focus.** The cluster shows while the pointer is over the row, or while keyboard focus is on one of its own buttons, so Tab from the open control still reaches Edit and the cluster then shows. Focus on the row's open control alone (the cursor moved by `j`, `k` or a click) no longer reveals it. This holds in every list, so the cursor never covers a title.
- **Keyboard focus on a row outlines the row.** The focus ring of a row's open control is drawn as an inset ring on the row's own edge, inside its rounded box, not around the title column. Focus stays visible with 3:1 contrast. The selected bar and fill are unchanged.
- **A web address in a row's title reads short.** In task rows, an `http` or `https` address inside a title shows as its host without `www.`, then `/…/` and the last path segment, cut at 24 characters (`example.com/…/segmentseg…`). Query and fragment are left out. The full title is in the row's tooltip and description. The stored title, the editors, the task page, search and every export keep the full text.

Every change is interface only and writes nothing, so offline use and sync are unchanged.

Out of scope: the Inbox count (`state-fixes`); what a click does on a row (`click-selects-title`); the trailing link chip (`row-link-label-in-name`); Process the Inbox (`triage-decision-groups`); the task panel (`task-panel-timeline`); addresses in notes, which are already links.

Advances the ROADMAP section "UX polish (2026-11 feedback)".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `task-list-presentation`: "Revealed row actions" reveals on pointer or own focus only; "Selected row indicator" says where the keyboard focus ring is drawn; one requirement is added for web addresses in a row's title.

## Impact

- Changed: `web/src/app/task-list/RowActionCluster.tsx` (the reveal condition), `web/src/index.css` (the cluster's reveal, the row's focus ring, and the `[data-in-panel]` rule from `state-fixes` folded into the general one), `web/src/app/TaskRow.tsx` (`RowTitle` renders the short address, the tooltip and the description).
- New: `web/src/lib/shortAddress.ts` with its tests.
- Tests: `web/src/app/taskRow.test.tsx`, `web/src/app/inboxSplit.test.tsx`, `web/src/app/task-list/rowEditAction.test.tsx`, `web/src/app/task-list/revealRow.test.ts`; stories `web/src/app/taskRow.stories.tsx` (`ActionsRevealed`, `Selected`, a new `AddressTitle`).
- Docs: `docs/interface-guide.md` (rows).
- No op field, no route, no server change, no environment variable, no dependency.
