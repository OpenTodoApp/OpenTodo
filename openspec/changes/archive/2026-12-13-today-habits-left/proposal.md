# Proposal

## Why

On a phone, Today's habits row shows three cards and folds the rest into "+N". N counts every folded habit, kept or not, so with eight habits it reads "+5" all day even after all five are kept (GitHub issue #2088, point 3). The row should say what is left to do.

## What Changes

- **"+N" counts what is left.** N is the number of folded habits still to do today. Keeping one lowers it; taking a check-in back raises it again.
- **Gone when nothing is left.** When every folded habit is kept, the "+N" link is not shown. The "Habits" link above the row still opens the Habits screen.

Unchanged: which habits get a card, their order, the grid, kept cards staying tinted until the day ends, and the strip while Habits is off or not decided.

Out of scope: hiding kept habits, listing every habit in Today on a phone, and reordering habits (the other requests in #2088).

Advances the ROADMAP item "Habits area".

## Capabilities

### Modified Capabilities

- `habits`: "Habits strip in Today": "+N" counts the folded habits still to do.

## Impact

- `web/src/app/habits/TodayStrip.tsx` (desktop and phone), `habitsScreen.test.tsx`, `docs/habits.md`.
- No data change, no new op field, no new message, no new dependency.
