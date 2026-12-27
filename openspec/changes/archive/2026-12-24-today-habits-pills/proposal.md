# Proposal

## Why

On a wide list, Today's habits are cards: a 32 px ring, the title and a measure on two lines, a border. Five habits take a band about as tall as two task rows and a half, long names wrap or squeeze, and the measures ("Back on track", "1 of last 1") are more to read than to use. The maintainer found the strip heavy and hard to read (2026-12-24) and chose variant A · Pills from the workbench proposal `today-habits-compact` over B · Rows and C · One line.

## What Changes

- Each habit in Today's strip becomes a **pill**: one line, a small ring (20 px) in the habit's hue and the whole title, no border, flowing along the row and wrapping, at every width the strip shows (the phone keeps its one Habits row).
- The measure is no longer drawn on the pill: it is the pill's tooltip and is read to assistive technology. The Habits screen and the habit's page keep it.
- The narrow list's stacked grid and its "+N" link go: pills wrap, so every habit shows.
- Unchanged: which habits show and in what order, the ring that checks in (and takes it back, adds a step for an amount), the rest of the pill opening the habit, the right-click menu, the kept tint, the move under Done today once all are kept.

ROADMAP: none (an enhancement from the maintainer's feedback).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `habits`: "Habits strip in Today" describes pills instead of cards.

## Impact

- `web/src/app/habits/TodayStrip.tsx`, `DayMark.tsx` (a small size), tests and the strip's stories, `docs/habits.md`, `docs/design-decisions.md`, a changelog fragment. The proposal story is removed. No op, route, setting, string or dependency.
