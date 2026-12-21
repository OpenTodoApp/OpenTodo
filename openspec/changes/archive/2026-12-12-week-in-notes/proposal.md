## Why

A week of notes holds decisions, loose ends and questions that nobody reads again. The weekly review already walks older notes one by one; it has no view of what the week's notes add up to.

## What Changes

- With the assistant on, the weekly review's Notes step offers **Sum up the notes of this week** when notes changed in the last seven days.
- One reviewed assistant turn reads those notes (as pasted, untrusted material) and proposes a new note "Week in notes, <dates>": what they were about in at most five bullets with links to the notes, then the open questions they leave; plus up to seven tasks for what they say to do that is not a task yet.
- Nothing lands before the person applies the proposal.

## Capabilities

### New Capabilities
- `week-in-notes`: the assistant's summary of the week's notes in the weekly review.

### Modified Capabilities

## Impact

- Web only: `lib/weekInNotes.ts` (which notes, the pasted text), `app/notes/WeekInNotes.tsx` (lazy, in the review's Notes step), the prompt in `app/notes/noteAssistant.ts`. Uses the existing assistant tools (`create_note`, `create_tasks`, `search_tasks`) and the review of proposals; no server change.
