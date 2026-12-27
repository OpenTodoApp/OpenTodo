# The last day every N months

## Why

GitHub issue #3219 (follow-up of #2664): the rule grammar reads `every last day` (monthly) and `every 6 months on the last weekday`, but not `every 6 months on the last day`. `every 6 months` from 28 February moves to the 28th for good, so a half-yearly task on a month's last day had no rule.

## What Changes

- The grammar reads `every N months on [the] last day`; it repeats on the last day of every Nth month counted from the due date's month, like the weekday form.
- `every month on the last day` is stored as `every last day`.
- CalDAV maps it to and from `FREQ=MONTHLY;INTERVAL=N;BYMONTHDAY=-1`.
- The rule reads in every shipped language ("Alle 6 Monate am letzten Tag").
- Habits schedule it with the same month phase.

No new op field, no route, no environment variable. A 1.0 device shows the rule as text, as for the weekday form.

ROADMAP.md: none (an enhancement from an issue).

## Capabilities

### Modified Capabilities

- `recurring-tasks`: a new requirement, the last day every N months.
