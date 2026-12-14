## Why

With Show calendar events on, Today lists every event of the subscribed calendars, including ones the person never acts on: a colleague's out-of-office, an all-hands they never attend. Today they can only hide a whole calendar, which also hides the events they do want (#2679).

## What Changes

- The details popover of an event in Today's agenda offers **Hide from Today**; an event whose series has another event in the device's cache offers **Hide this one** and **Hide all in this series**.
- Hiding removes it from Today's agenda (web, phone and the native Today) at once, with a "Hidden from Today" toast and **Undo**.
- **Show hidden events** in Today's **More actions** menu brings every hidden event back; it is offered while any is hidden.
- A hidden event stays on Day, Week, Month, the Plan, Upcoming's agenda and the sidebar's schedule, and still counts as busy.
- The hidden list belongs to this device: kept in its local store, not synced, never an op.

Out of scope: syncing the list across devices (it would need a new `user_prefs` field), a list of hidden events to restore one by one, hiding from Upcoming's agenda, long-press and right-click entries (the popover already opens with a tap, a click and Enter).

Roadmap: none; a refinement of `today-agenda`.

## Capabilities

### New Capabilities

### Modified Capabilities
- `today-agenda`: an event or its series can be hidden from Today on this device.

## Impact

- Web: `web/src/lib/hiddenEvents.ts` (the read), `web/src/lib/hideEvent.ts` (the write, lazy), `web/src/app/calendar/HideEventActions.tsx` (lazy), `TodayAgenda.tsx`, `CalendarEvents.tsx` (popover actions), `task-list/ListMenu.tsx`, five new strings in every catalog. No op field, no migration, no new environment variable.
