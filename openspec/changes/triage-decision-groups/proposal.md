# Proposal

## Why

Process the Inbox at 1280 px (seeded preview, 2026-12-07, `shots/ideas/triage-1280-light.png`) shows its eleven decisions as one wrapping row of equal buttons: Today, Schedule, Move, Delegate, Labels, Someday, Complete, Trash, Skip, then Back and Open alone on a second line. Nothing says which answers belong together. Someday, a "when", sits between Labels and Complete. Trash, the one destructive choice, sits between Complete and Skip, and Skip and Back, which decide nothing, look like decisions. The card shows the title and notes, but not that the task has two open subtasks, which matters when deciding whether it is a project or a task.

The open change `phone-triage` grouped the same decisions for a phone (Today, Schedule, Move, Complete and More; Back and Skip apart) and left every width from 768 px as it was. This change gives the wider screen the same reading, by intent, so both widths teach one order.

## What Changes

From 768 px:

- **The decisions are four groups by intent**, separated by a wider gap than the buttons inside them, in one row that wraps by group:
  - **When:** Today, Schedule, Someday.
  - **Where:** Move, Labels, Delegate.
  - **Done:** Complete, Trash.
  - **The walk**, last: Back, Skip, Open.
- Each group is a named toolbar group for assistive technology. The keys, the buttons' names, the primary style of Today and what every decision writes stay as they are.
- **The card shows the open subtasks**, read-only, under the notes: up to five titles, then "and 3 more". A task without open subtasks shows nothing new. This applies at every width, since the card is the same on a phone.

Every control writes what the same decision writes today, so offline use and sync are unchanged.

Out of scope: below 768 px (`phone-triage`); the keys; the queue, its count and the header (`state-fixes`); the pickers; the Inbox list (`inbox-row-polish`); the Clarify move of the Open Loops home, which keeps its card and gets the groups because it uses the same bar.

Advances the ROADMAP section "UX polish (2026-11 feedback)".

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `inbox-triage`: two requirements are added (the decisions in groups from 768 px; the card shows open subtasks). The requirements that `phone-triage` and `state-fixes` modify are not touched.

## Impact

- Changed: `web/src/app/TriageBar.tsx` (the row from 768 px as four groups), `web/src/app/TriageView.tsx` (the decisions carry their group; the card's subtasks).
- Tests: `web/src/app/triageView.test.tsx`; stories `web/src/app/triage.stories.tsx` (`TaskWithNotes`, `FullInbox`, a new `WithSubtasks`).
- Docs: `docs/process-the-inbox.md`.
- No op field, no route, no server change, no environment variable, no dependency.
