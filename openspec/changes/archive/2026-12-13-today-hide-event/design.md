## Decisions

- **D1 Per device, not per account.** The list is kept in the device's meta store (`today.hiddenEvents`), as the grid preferences are. Syncing it would need a new `user_prefs` field, and the op schema is additive only with a design doc for each field; a device-local list ships without one and can be moved to the account later by reading the stored list once. The issue asked for sync; this is the main call to confirm.
- **D2 What is hidden.** One occurrence by its event id (stable: a hash of the calendar, the UID and the instance) with the day it was hidden on, forgotten once that day has passed; a series by its calendar and UID. A series is offered when the device's cached window (Day and Week's, about eight weeks) holds another event with the same calendar and UID.
- **D3 Where.** Only Today's agenda (web, phone and the native Today, which read the same `useTodayAgenda`). Upcoming's agenda, the grid, the Plan and the sidebar's schedule keep showing it, and busy time is unchanged.
- **D4 Bringing them back.** Undo on the toast for the last hide; **Show hidden events** in Today's menu for all of them. No list to restore one by one: it would be a new screen for a rare need.
- **D5 Where the action is.** In the event's popover, which a tap, a click and Enter already open on every width; no long-press or right-click menu of its own.
- **D6 First load.** The read and the filter are in Today's path (a few hundred bytes); the actions and the write load with the popover (`HideEventActions`, `lib/hideEvent.ts`).

## Data model

None in the op log. One device-local meta key: `{ events: { id, day }[], series: string[] }`.

## Interface budget

No new chrome: two buttons at the end of an existing popover, one item in Today's existing menu while events are hidden.

## Size

No dependency. The entry chunk measured 371,668 bytes gzip against the 371,712-byte budget.
