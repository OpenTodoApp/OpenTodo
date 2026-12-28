# Proposal

## Why

A person's page says what is open with them, and nothing about what was. The standalone OpenTodo People keeps the moments spent with someone in a diary, and the maintainer asked for it to come into OpenTodo as beautiful as it is there. Before a call, the last time you spoke is worth as much as the tasks.

This is the first half of the step announced as "memory and diary". Dates to remember, a rhythm for keeping in touch and photos on a moment are changes of their own.

## What Changes

- **Keep a moment**: a call, a message or time together, on a day, with one or several people, in a few words and perhaps a place.
- **Diary**, a page of the People space: every moment by month, the newest first, and on top what happened on this day in other years.
- **Story**, beside Open on a person's page: the moments with them.
- **API, terminal and AI apps**: `/api/v1/moments`, `ot people diary`, `ot people moment`, and `list_moments` and `create_moment` for an app the user lets see their people.

Moments are personal, work offline and are encrypted under end-to-end encryption. No reminder, count or streak comes with them. No environment variable, no outbound request, no dependency. Not **BREAKING**.

## Out of scope

- Photos on a moment, birthdays and other dates, a rhythm for keeping in touch.
- Making a moment from a calendar event.

ROADMAP: a `people-diary` row beside `people`.

## Capabilities

### Modified Capabilities

- `people`: moments, the diary and a person's story, their API and tools.
