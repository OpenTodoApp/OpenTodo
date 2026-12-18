# Proposal

## Why

Daily notes open one day at a time: there is no way to read the last days one after the other, to see which days have a note, or to jump to a day other than with ‹ and ›. Poznote and journal apps show the days stacked, a month to pick from, and links to "tomorrow" or "Friday". This is the fifth of six note features pixari chose on 2026-12-18 (notes laid out as A · Foglio).

## What Changes

- **Journal**: a new entry under Today's note in the Notes sidebar (only while Daily notes is on) opens the journal beside the list on a computer and as a page on a phone, at `/notes/journal`: a month with a dot on every day that has a note, then the daily notes newest first, each with its day and text. A day's title opens its note; ten days at first, then Show more. A **Today's note** button shows while today has no note yet. Reading writes nothing.
- **Choose a day**: a calendar button in a daily note's header opens the same month; a pick opens that day, and **Journal** opens the journal.
- **Links to a day**: in the `[[` picker, "today", "tomorrow", "yesterday" (in the app's language or English, from two letters) or any date quick add reads ("friday", "25 dec") offers that day's note first, marked Daily note. Picking it makes the day's note if it has none (from the template, as opening the day and typing would) and links to it; the link names the date, read once, so it keeps pointing at the same day.

## Capabilities

### Modified Capabilities

- `daily-notes`: new requirements "Journal" and "Links to a day".

## Impact

- Web only: `app/notes/Journal.tsx` (lazy), `app/notes/DailyNote.tsx`, `app/datetime/DateField.tsx` (`CalendarGrid` gains `noted`), `lib/dayLinks.ts`, `app/NotesEditor.tsx`, `lib/linkPicker.ts`, `app/LinkOption.tsx`, the router (`/notes/journal`), the Notes sidebar, locales, tests, `docs/`.
- No server, op or data change. The entry chunk stays within its budget.
