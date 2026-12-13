## Why

An amount habit's day mark ("Water, 8 glasses") fills by its share, drawn as a conic gradient. CSS cannot transition a gradient, so a press jumps from 3/8 to 4/8, and only the number says the press counted (#2681).

## What Changes

- The filled part of an amount habit's mark sweeps from the old share to the new one over the moment duration, wherever the mark shows (the Today strip, the Habits screen, the habit's page, the calendar's day marks). Subtracting sweeps back.
- Under reduced motion, or with motion set to none, it changes at once, as now.

Out of scope: any other mark state (kept, tiny, skipped) and the completion sequence. Advances no ROADMAP item; polish to `habits`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `habits`: an amount mark sweeps to its new share.

## Impact

- `web/src/app/habits/DayMark.tsx` sets the share as a custom property; `web/src/index.css` registers it (`@property --share`) and draws the gradient. No data, op or server change.
