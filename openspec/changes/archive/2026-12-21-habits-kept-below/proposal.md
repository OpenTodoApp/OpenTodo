# Kept habits wait under Done today

## Why

GitHub issue #3422, from a person on Discord: once every habit of the day is ticked off, the Habits card ("Habits 1 of 1") still takes the top of Today, the most visible place, for something that needs nothing more today. They asked for it to be tucked under Done today.

## What Changes

- While a habit of today is still to do, Today shows its habits where it does now: above the first task group (the wide strip of cards, the phone's Habits row, the native Habits card).
- Once every habit of today is kept, the same strip, row or card moves to the end of the list: after Done today (when shown) and before Close the day. Nothing else about it changes: it still opens Habits, a card's mark still takes a check-in back.
- Taking a check-in back makes a habit due again, and the habits return to the top.
- Native Today (iOS, Android) needs no code of its own: the `habits` card of the `today` view carries `end: true`, which both shells already draw after the sections.

No new op field, no route, no setting, no environment variable. ROADMAP.md: none.

Out of scope: hiding the habits altogether, or folding them inside the Done today group.

## Capabilities

### Modified Capabilities

- `habits`: where Today shows its habits once all are kept.
