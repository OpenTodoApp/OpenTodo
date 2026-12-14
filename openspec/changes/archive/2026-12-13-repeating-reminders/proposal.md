# Repeating reminders

## Why

People asked for tasks that repeat every N minutes or hours (GitHub issue #1735): take a pill every 4 hours, call back until someone answers, water the seedlings until done. What they need is not a task that recurs every hour (an hourly series fills the history with occurrences nobody wants) but a reminder that keeps nagging until the task is done. The maintainer decided on that: no hourly repeat rule, a repeating reminder instead.

## What Changes

- A time reminder (relative, absolute or deadline) gets an optional interval, `repeat_minutes`, 15 to 1,440 minutes. Once its firing time has passed it fires again every interval until its task is completed or deleted, the reminder is deleted, or the interval is turned off.
- The repeat firings are derived, never written, exactly like reminders on missed occurrence days: the in-app watcher, the phone shells' schedule and the server's push scheduler compute the latest (or next) interval firing from the stored firing time. A delivery or a dismissal at or after a firing answers that firing only.
- The reminder editor in the task panel gets one Repeat select (Doesn’t repeat, every 15 or 30 minutes, every hour, every 2 or 4 hours); a repeating reminder's chip shows a repeat mark.

Not **BREAKING**: one additive nullable field on `reminder`; older clients ignore it, and their reminders fire once as before.

Out of scope: a repeat rule more often than daily for tasks; an interval in the CLI, agent tools and CalDAV alarms (they keep the field as it is; the REST reminder routes take it like any reminder field, in the OpenAPI description); a cap on the number of repeats; repeats of an absolute reminder on a repeating task (its instant never moves on, so it would never stop).

ROADMAP: not on the roadmap; GitHub issue #1735.

## Capabilities

### Modified Capabilities

- `reminders`: ADDED "Repeating reminders".
