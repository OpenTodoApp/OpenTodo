## Why

Two small calendar evolutions from the enhancement triage of 1 January 2027: the planning list shows one source at a time, so a task whose place the person forgets is hard to find (#3439), and only a new task can follow an event, not one that already exists (#3897).

## What Changes

- The planning list has **Find a task**: typing lists the open tasks anywhere whose title or description holds the words, to drag or place like any other.
- Under an event's **Tasks**, typing also offers up to five open tasks that match; choosing one links it to the event, on the event's day, keeping its time.

## Impact

- Web: `app/calendar/PlanPanel.tsx`, `planSource.ts`, `EventTasks.tsx`, translations, two guides.
- No op field, route or setting is added.
