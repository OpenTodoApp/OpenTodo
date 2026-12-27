# A reusable list's card counts its open tasks

## Why

Reported on Discord after #3181: an area's card on the phone's Projects tab now counts its open tasks, but a reusable list's card still shows "30 of 31" and a progress bar. A reusable list is restocked rather than finished, and project-organization already says it shows no progress on its page and in its All projects row.

## What Changes

- On a phone's Projects tab, the card of a reusable list shows its open tasks ("1 open task"), counted as an area's card counts them, in place of "done of total", and no progress bar.
- Every other card is unchanged.

No new op field, no route, no environment variable; the counts are the device's own, as before.

## Out of scope

- The desktop All projects table (its Progress cell is already empty for a reusable list).

ROADMAP.md: none (an improvement from feedback).

## Capabilities

### Modified Capabilities

- `phone-ui`: a reusable list's card on the Projects tab.
