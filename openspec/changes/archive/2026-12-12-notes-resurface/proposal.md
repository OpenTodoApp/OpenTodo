# Proposal

## Why

Notes are written once and rarely read again. A thought from last month that should have become a task, or an idea worth another look, stays buried under newer notes. People need their older notes brought back a few at a time, with one quick decision for each, without having to remember to look.

## What Changes

- **Resurface**: a screen that brings back a few notes a day, one at a time, at reading width. For each the person chooses **Keep** (it comes back later, after 3, then 7, 30 and 90 days), **Make task** (a task from the note, which stays and comes back later as with Keep) or **Shelve** (notes-shelve). Each choice is one Undo.
- What it picks: notes changed yesterday that have not come back yet, then older notes whose day has come. Shelved notes, templates and daily notes stay out.
- Opens from a **Resurface** row in the Notes space of the sidebar (with a dot while notes are waiting), from the palette and on `g b`.
- A new step **Notes** in the weekly review, after Mind sweep: every note whose day has come, past today's few, with the same three choices.
- Setting: **Notes per day** (5 by default, 1 to 20, or Off) in Settings → General → Notes.
- A synced personal entity `resurface`, one row per note the person has decided on, keyed by the note's id: when it comes back next and how far along the intervals it is. It never reaches other members of a shared project.
- On a phone, the three choices sit in a bar at the bottom; a swipe right keeps, a swipe left shelves.

Out of scope: Ripe notes and On this day (later ideas in the plan).

Not **BREAKING**: one additive entity and one additive preference; no new environment variable. An older client ignores both.

Advances the ROADMAP item "Notes area".

## Capabilities

### New Capabilities

- `notes-resurface`: the Resurface queue, screen, actions, setting and sidebar row.

### Modified Capabilities

- `weekly-review`: "Review steps" gains the Notes step.

## Impact

- `internal/sync/ops.go` Schema (`resurface`, `user_prefs.notes_per_day`), the generated op schema, the export.
- Web: `lib/db.ts`, `lib/types.ts`, `lib/ops.ts`, new `lib/resurface.ts`, new `app/notes/ResurfaceView.tsx`, the router, sidebar, palette, shortcuts, the weekly review, Settings → Notes, locales.
- Docs: a help page for Resurface; the weekly review page.
