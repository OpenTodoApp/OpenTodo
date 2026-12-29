# Proposal

## Why

The demo turns on every workspace feature, but its sample data holds only tasks, projects and views. A visitor who opens Notes, Routines or a task's tracked time finds an empty page, and it reads as if something were missing. Habits says "Habits is off": it turns on by itself only for an account that holds a habit. People, the personal space with the most to show, is off.

## What Changes

- **Notes**: a few notes in the sample data, one of them in the shared Home renovation project and one in Work, written as Markdown like `create_note`.
- **Habits**: switched on, with three daily habits with kept days in the last two weeks, so each shows a streak in progress, a weekly target and a month with gaps.
- **A routine**: "Waiting follow-up", the starter of the same name on the `waiting` label. Routines never run on a demo instance: the Routines page knows that without asking the server (which refuses the routes) and says automations are off, instead of "Offline" and "Needs a connection".
- **Tracked time**: a handful of time entries over the last days on sample tasks.
- **People**: People is switched on for the visitor, with three sample people (dates, ways to reach them, gift ideas), one circle and a link to a sample task. Goals and the other personal spaces stay off, so the sidebar does not fill up.

Out of scope: amount habits, daily notes, goals and objectives, focus sessions, frames and slots; any change to the limits, the expiry or what is refused on a demo.

No ROADMAP item: it improves the existing public demo. No new environment variable, no change to the op format.

## Capabilities

### Modified Capabilities

- `demo-mode`: the seeded data also holds notes, habits with kept days, a routine, tracked time and People with sample people.

## Impact

`internal/demo/seed.go`, `everyday.go` and the test; `web/src/app/routines/RoutinesView.tsx`; `docs/self-hosting/demo.md`. A sandbox grows by about 400 ops and 310 KB in the database (design D2); the seed is not charged to the visitor's budget.
