# Proposal

## Why

Statistics shows a year of done tasks, but writing is invisible there: someone who keeps notes every day sees nothing of it. The notes plan ends with a quiet record of writing, with no score and no streak.

## What Changes

- **A year of notes**: a heatmap under "A year of done tasks", in the same grid of 53 weeks and five shades, counting the notes the user wrote per logical day. It shows only where Notes is on and at least one note was written in those weeks.
- Counted: standalone notes with a title or text, personal or in a project that is not shared; templates, notes in the Trash and notes of a project in the Trash are not. A shelved note still counts: it was written.
- No streak, no score, no comparison: the summary says how many notes and the busiest day.

Not **BREAKING**: no schema change; computed on the device.

Advances the ROADMAP item "Notes area".

## Capabilities

### Modified Capabilities

- `statistics`: new requirement "A year of notes".

## Impact

- Web: `lib/dashboard.ts` (the heatmap grid shared by both panels), `StatsView.tsx`, locales.
- Docs: the statistics help.
