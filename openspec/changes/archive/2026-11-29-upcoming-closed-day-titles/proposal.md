# Proposal

## Why

In Upcoming, a day the calm summary closes shows its first titles after its count, but a day the user closes by hand shows only the count (#2203). Today and Tomorrow, the days people close most, never get the titles, nor does any day while Later days is In full. A closed day should read the same whichever way it was closed.

## What Changes

- **Every closed day bar in Upcoming shows its first titles.** A day the user collapses by hand, including Today, Tomorrow, Today's parts under Start with Today, and every day while Later days is In full, shows the faint, ellipsis-cut titles of its first tasks after its count, as a summarised later day does.
- **Other lists keep the count only.** A collapsed date group in a project, label or saved view, and every other group bar, stays as it is.

Out of scope: when a day is closed (the first three days are still listed in full, Later days is unchanged); the Earlier group, which is not a day; the phone's own bars, which render through the same list and get the titles with it.

Advances no ROADMAP item; it answers #2203.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `builtin-view-options`: Calm Upcoming's closed bar is how every closed day in Upcoming reads.
- `task-list-presentation`: Group headers name the Upcoming exception to a collapsed group showing only its count.

## Impact

- `web/src/app/task-list/ListGroups.tsx` (`HeadedGroup`)
- `web/src/app/calmUpcoming.test.tsx`, `docs/today-and-upcoming.md`
- No server, API, op or data change.
