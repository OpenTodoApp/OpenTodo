# Design

## Context

- `calendar_events` caches the occurrences of subscribed and connected calendars. `calfeed.Event.Guests` is a yes or no, for the edit lock.
- People are encrypted under end-to-end encryption, so the server cannot say who a guest is. The device can.
- Titles and locations of cached events are readable by the server already; so will the guests be.

## Decisions

### D1. Guests are cached only for someone who uses People

A guest's name and address are other people's data. The server keeps them only while the calendar's owner has `user_prefs.people` on: `calendar_event_guests(subscription_id, uid, instance, guests)`, with the series' list once (instance `''`) and one row for an occurrence that differs. `calendar_guests_kept(subscription_id)` marks a calendar read with them; without the mark a refresh is unconditional, so an unchanged calendar is still read once after People is turned on. Turned off, they are not served from that moment, and the next refresh deletes them.

At most 50 guests an event, a name of 200 characters, an address of 254. Rooms and resources (`CUTYPE`) are left out; the organiser counts as a guest. Server data, as the cached events are: never an op, never in the export or a backup's op history.

Rejected: always keeping them, which collects addresses for people who never asked; asking the calendar when an event is opened, which fails offline and tells the calendar's server what the user looks at.

### D2. Only the owner reads them

`GET /api/v1/calendar-feeds/events` adds `guests: [{name, email}]` to an event when the caller added the calendar, has People on, and calls from a session or with a full-access token not limited to workspaces: the same callers who reach people (`people` D4). Members a calendar is shared with, and `read` and `agent` tokens, get the event as today.

### D3. Who is in an event

A pure rule, the same in `web/src/lib/persons.ts` and `internal/persons`, over the shared vectors. A person is in an event when

1. a guest's address is one of their email addresses, whatever its case, or
2. a guest without such a match has their name or nickname, whatever its case, or
3. the event has no guests, and their name or nickname stands in its title as whole words, written with the same case ("Lunch with Marco").

As everywhere, what fits two people fits nobody. The third rule serves private appointments, which have no guest list; the same case keeps "May planning" from being a meeting with somebody called may, and a guest list always wins over the title.

### D4. In the event's details

The popover lists each person with their face, their name (a link to the page) and their open tasks in the page's order: waiting on, to talk about, to do. Three tasks a person, then a link that says how many more; ten people. Completing and adding stay where they are. Drawn as "In a meeting" in the workbench of the `people` change and the same in all its variants.

On a person's page, Details starts with up to three next meetings of the cached window. Nothing is fetched for it and nothing shows when there is none.

### D5. AI apps

`list_calendar_events` adds `people: [{id, name}]` for the saved people in an event, under `people` D8: only while the user lets AI apps see their people, People is on, and never a person hidden from them. The guest list itself is never given to an app.

## Security

- Guest names come from strangers: length-bound, control characters removed, drawn as text, untrusted text for an app.
- A shared calendar must not tell its members who its owner meets (D2).
- Memory: guests count towards `MaxKeptBytes`.
