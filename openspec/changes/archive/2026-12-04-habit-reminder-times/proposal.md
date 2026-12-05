# Habits reminded several times a day

## Why

Some habits are done in parts across the day: ten push-ups three times, a tablet morning, noon and night. A habit had one Remind me at time, and a reminder's Done completed the habit's task instead of checking in, so it could not add one part of a daily amount (GitHub issue #2459).

## What Changes

- The habit form's Remind me at gains **Another time**, up to five more times the same day, each a reminder after the due time on every scheduled day.
- A reminder's Done on a habit is its check-in: one step of a daily amount, or the day done.

Not **BREAKING**: reminders are ordinary relative reminders with derived ids; no schema change.

Out of scope: a home-screen widget for habits (the issue's last idea).

ROADMAP: not on the roadmap; GitHub issue #2459.

## Capabilities

### Modified Capabilities

- `habits`: ADDED "More reminder times a day".
