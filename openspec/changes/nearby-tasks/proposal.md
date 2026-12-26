# Proposal

## Why

Issue #3022 asks for errands without a date: "pick up the sportswear next time I'm in town". Tasks already carry a location (their own coordinates or a saved location), and arrive reminders exist, but each reminder has to be set task by task, and nothing shows what can be done where the person is now. The data is there; only the question "what can I do here?" has no answer.

## What Changes

- A **Nearby** list: the open tasks whose location has coordinates (the linked saved location's, else the task's own) within a radius of the device's position, nearest first, each with its distance. Radius 500 m, 2 km (default) or 5 km, kept on the device.
- The position is asked for only when the person opens the list and taps "Use my position"; it is read on the device, used there, and never sent to the server or stored in synced data.
- Where the list lives is chosen from the prototype (canvas variants A inside Locations, B a view of its own, C a row on Today); see design.md.

Out of scope: notifications when coming near (arrive reminders already do that, per task); route or travel distance (straight-line distance only); watching the position in the background; a server route; tasks whose location is encrypted and unreadable on this device.

No new route, environment variable, dependency or op field. **Not BREAKING.**

Roadmap: none (an evolution of task locations, asked for by a user; pixari approved it on 26 December 2026).

## Capabilities

### Modified Capabilities

- `task-locations`

## Impact

`web/src/lib/locations.ts` (distance and the nearby query), a new list screen in `web/src/app/locations/`, router and command palette, `web/src/locales`, docs `docs/` user guide for locations.
